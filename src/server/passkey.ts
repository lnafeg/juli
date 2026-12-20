import {
  base64UrlToBytes,
  generateSecureToken,
  randomId,
  sha256Hex,
} from "./crypto";
import {
  createSessionForUser,
  sanitizeEmail,
  sanitizeShortText,
  sanitizeTelegram,
  verifyConfirmedBookingOwnership,
} from "./account";
import type { DbLike } from "./types";

const WEBAUTHN_CHALLENGE_TTL_MINUTES = 5;

/**
 * Generates a WebAuthn registration challenge (strictly post-payment for confirmed bookings).
 */
export async function startPasskeyRegistration(
  db: DbLike,
  input: {
    bookingId: string;
    statusToken: string;
    alias: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; challenge: string; userHandle: string; expiresAt: string }
  | { ok: false; statusCode: 400 | 401 | 403 | 404; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const check = await verifyConfirmedBookingOwnership(db, input.bookingId, input.statusToken);
  if (!check.ok) return check;

  const alias = sanitizeShortText(input.alias, 60);
  if (!alias) {
    return { ok: false, statusCode: 400, error: "Elegí un alias para registrar tu passkey." };
  }

  const challenge = generateSecureToken(32);
  const challengeHash = await sha256Hex(challenge);
  const expiresAt = new Date(
    Date.parse(nowIso) + WEBAUTHN_CHALLENGE_TTL_MINUTES * 60_000
  ).toISOString();
  const userHandle = check.booking.user_id ?? randomId("usr");

  const pendingProfile = {
    userId: userHandle,
    alias,
    email: sanitizeEmail(input.email),
    telegramHandle: sanitizeTelegram(input.telegramHandle),
    timezone: sanitizeShortText(input.timezone, 64) || check.booking.visitor_timezone || "UTC",
    limitsNotes: sanitizeShortText(input.limitsNotes, 600),
  };

  await db
    .prepare(
      `INSERT INTO webauthn_challenges
       (id, challenge_hash, purpose, booking_id, user_id, pending_profile_json, expires_at, created_at)
       VALUES (?, ?, 'register', ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId("wac"),
      challengeHash,
      check.booking.id,
      userHandle,
      JSON.stringify(pendingProfile),
      expiresAt,
      nowIso
    )
    .run();

  return { ok: true, challenge, userHandle, expiresAt };
}

export async function completePasskeyRegistration(
  db: DbLike,
  input: {
    challenge: string;
    credentialId: string;
    publicKeyJwk: JsonWebKey;
    clientDataJSON: string;
    expectedOrigin: string;
    transports?: string[];
    nowIso?: string;
  }
): Promise<
  | { ok: true; userId: string; rawSessionToken: string; expiresAt: string }
  | { ok: false; statusCode: 400 | 401; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const challengeHash = await sha256Hex(input.challenge);

  const row = await db
    .prepare("SELECT * FROM webauthn_challenges WHERE challenge_hash = ? AND purpose = 'register'")
    .bind(challengeHash)
    .first<{
      id: string;
      booking_id: string;
      user_id: string;
      pending_profile_json: string;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.used_at !== null || row.expires_at <= nowIso) {
    return { ok: false, statusCode: 401, error: "Desafío passkey expirado o ya utilizado." };
  }

  const clientBytes = base64UrlToBytes(input.clientDataJSON);
  if (!clientBytes) {
    return { ok: false, statusCode: 400, error: "clientDataJSON malformado." };
  }

  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    clientData = JSON.parse(new TextDecoder().decode(clientBytes));
  } catch {
    return { ok: false, statusCode: 400, error: "clientDataJSON inválido." };
  }

  if (
    clientData.type !== "webauthn.create" ||
    clientData.challenge !== input.challenge ||
    clientData.origin !== input.expectedOrigin
  ) {
    return { ok: false, statusCode: 401, error: "Verificación WebAuthn rechazada." };
  }

  try {
    await crypto.subtle.importKey(
      "jwk",
      input.publicKeyJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
  } catch {
    return {
      ok: false,
      statusCode: 400,
      error: "Clave pública passkey no soportada (se requiere ES256 P-256).",
    };
  }

  const consume = await db
    .prepare(
      "UPDATE webauthn_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?"
    )
    .bind(nowIso, row.id, nowIso)
    .run();
  if (consume.meta.changes !== 1) {
    return { ok: false, statusCode: 401, error: "Desafío passkey ya consumido." };
  }

  const profile = JSON.parse(row.pending_profile_json) as {
    userId: string;
    alias: string;
    email: string | null;
    telegramHandle: string | null;
    timezone: string;
    limitsNotes: string;
  };

  let userId = profile.userId;
  if (profile.email) {
    const existing = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(profile.email)
      .first<{ id: string }>();
    if (existing) userId = existing.id;
  }

  const userExists = await db
    .prepare("SELECT id FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string }>();

  if (!userExists) {
    await db
      .prepare(
        `INSERT INTO users (id, alias, email, telegram_handle, timezone, limits_notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        userId,
        profile.alias,
        profile.email,
        profile.telegramHandle,
        profile.timezone,
        profile.limitsNotes,
        nowIso,
        nowIso
      )
      .run();
  }

  await db
    .prepare(
      `INSERT INTO webauthn_credentials (id, user_id, credential_id, public_key_jwk, algorithm, sign_count, transports_json, created_at)
       VALUES (?, ?, ?, ?, 'ES256', 0, ?, ?)`
    )
    .bind(
      randomId("wacrd"),
      userId,
      input.credentialId,
      JSON.stringify(input.publicKeyJwk),
      JSON.stringify(input.transports ?? []),
      nowIso
    )
    .run();

  await db
    .prepare("UPDATE bookings SET user_id = ?, updated_at = ? WHERE id = ?")
    .bind(userId, nowIso, row.booking_id)
    .run();

  const session = await createSessionForUser(db, userId, nowIso);
  return { ok: true, userId, ...session };
}
