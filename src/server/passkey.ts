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

async function createRegisterChallenge(
  db: DbLike,
  params: {
    bookingId: string | null;
    userHandle: string;
    alias: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    nowIso: string;
  }
) {
  const challenge = generateSecureToken(32);
  const challengeHash = await sha256Hex(challenge);
  const expiresAt = new Date(
    Date.parse(params.nowIso) + WEBAUTHN_CHALLENGE_TTL_MINUTES * 60_000
  ).toISOString();

  const pendingProfile = {
    userId: params.userHandle,
    alias: params.alias,
    email: sanitizeEmail(params.email),
    telegramHandle: sanitizeTelegram(params.telegramHandle),
    timezone: sanitizeShortText(params.timezone, 64) || "America/Argentina/Buenos_Aires",
    limitsNotes: sanitizeShortText(params.limitsNotes, 600),
  };

  const existingUser = await db
    .prepare("SELECT id FROM users WHERE id = ?")
    .bind(params.userHandle)
    .first<{ id: string }>();

  await db
    .prepare(
      `INSERT INTO webauthn_challenges
       (id, challenge_hash, purpose, booking_id, user_id, pending_profile_json, expires_at, created_at)
       VALUES (?, ?, 'register', ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId("wac"),
      challengeHash,
      params.bookingId,
      existingUser?.id ?? null,
      JSON.stringify(pendingProfile),
      expiresAt,
      params.nowIso
    )
    .run();

  return { ok: true as const, challenge, userHandle: params.userHandle, expiresAt };
}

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
    return { ok: false, statusCode: 400, error: "Elegí un alias para activar huella / Face ID." };
  }

  return createRegisterChallenge(db, {
    bookingId: check.booking.id,
    userHandle: check.booking.user_id ?? randomId("usr"),
    alias,
    email: input.email,
    telegramHandle: input.telegramHandle,
    timezone: input.timezone || check.booking.visitor_timezone,
    limitsNotes: input.limitsNotes,
    nowIso,
  });
}

/**
 * Optional pre-booking passkey registration (Turnstile-protected in HTTP route,
 * grants ZERO access to Juli and ZERO priority until a verified payment exists).
 */
export async function startPreBookingPasskeyRegistration(
  db: DbLike,
  input: {
    alias: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; challenge: string; userHandle: string; expiresAt: string }
  | { ok: false; statusCode: 400; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const alias = sanitizeShortText(input.alias, 60);
  if (!alias) {
    return { ok: false, statusCode: 400, error: "Elegí un alias para activar huella / Face ID." };
  }

  return createRegisterChallenge(db, {
    bookingId: null,
    userHandle: randomId("usr"),
    alias,
    email: input.email,
    telegramHandle: input.telegramHandle,
    timezone: input.timezone,
    limitsNotes: input.limitsNotes,
    nowIso,
  });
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
      booking_id: string | null;
      user_id: string;
      pending_profile_json: string;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.used_at !== null || row.expires_at <= nowIso) {
    return { ok: false, statusCode: 401, error: "La verificación expiró o ya fue utilizada." };
  }

  const clientBytes = base64UrlToBytes(input.clientDataJSON);
  if (!clientBytes) return { ok: false, statusCode: 400, error: "clientDataJSON malformado." };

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
      error: "Clave de huella / Face ID no soportada (se requiere ES256 P-256).",
    };
  }

  const consume = await db
    .prepare(
      "UPDATE webauthn_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?"
    )
    .bind(nowIso, row.id, nowIso)
    .run();
  if (consume.meta.changes !== 1) {
    return { ok: false, statusCode: 401, error: "La verificación ya fue usada." };
  }

  const profile = JSON.parse(row.pending_profile_json) as {
    userId: string;
    alias: string;
    email: string | null;
    telegramHandle: string | null;
    timezone: string;
    limitsNotes: string;
  };

  // Security invariant: self-reported email and telegramHandle during passkey
  // registration are NOT verified. NEVER auto-link to an existing user row
  // (prevents account/In1tial hijacking via spoofing). Juli can merge manually.
  const userId = profile.userId;

  const userExists = await db
    .prepare("SELECT id FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string }>();

  if (!userExists) {
    let emailToStore = profile.email;
    if (emailToStore) {
      const taken = await db
        .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1")
        .bind(emailToStore)
        .first<{ id: string }>();
      if (taken) {
        // Avoid UNIQUE conflict and never attach an unverified duplicate email to a new account
        emailToStore = null;
      }
    }
    await db
      .prepare(
        `INSERT INTO users (id, alias, email, telegram_handle, timezone, limits_notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        userId,
        profile.alias,
        emailToStore,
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

  if (row.booking_id) {
    await db
      .prepare("UPDATE bookings SET user_id = ?, updated_at = ? WHERE id = ?")
      .bind(userId, nowIso, row.booking_id)
      .run();
  }

  const session = await createSessionForUser(db, userId, nowIso);
  return { ok: true, userId, ...session };
}

export async function startPasskeyLogin(
  db: DbLike,
  nowIso = new Date().toISOString()
): Promise<{ ok: true; challenge: string; expiresAt: string }> {
  const challenge = generateSecureToken(32);
  const challengeHash = await sha256Hex(challenge);
  const expiresAt = new Date(
    Date.parse(nowIso) + WEBAUTHN_CHALLENGE_TTL_MINUTES * 60_000
  ).toISOString();

  await db
    .prepare(
      `INSERT INTO webauthn_challenges (id, challenge_hash, purpose, expires_at, created_at)
       VALUES (?, ?, 'login', ?, ?)`
    )
    .bind(randomId("wal"), challengeHash, expiresAt, nowIso)
    .run();

  return { ok: true, challenge, expiresAt };
}

function derEcdsaToRawP256(der: Uint8Array): Uint8Array | null {
  if (der.length === 64) return der;
  if (der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) offset += der[1] & 0x7f;
  if (der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  const r = der.slice(rStart, rStart + rLen);
  const sOffset = rStart + rLen;
  if (der[sOffset] !== 0x02) return null;
  const sLen = der[sOffset + 1];
  const s = der.slice(sOffset + 2, sOffset + 2 + sLen);

  const out = new Uint8Array(64);
  const rTrim = r.length > 32 ? r.slice(r.length - 32) : r;
  const sTrim = s.length > 32 ? s.slice(s.length - 32) : s;
  out.set(rTrim, 32 - rTrim.length);
  out.set(sTrim, 64 - sTrim.length);
  return out;
}

export async function completePasskeyLogin(
  db: DbLike,
  input: {
    challenge: string;
    credentialId: string;
    clientDataJSON: string;
    authenticatorData: string;
    signature: string;
    expectedOrigin: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; userId: string; rawSessionToken: string; expiresAt: string }
  | { ok: false; statusCode: 400 | 401; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const challengeHash = await sha256Hex(input.challenge);

  const challengeRow = await db
    .prepare("SELECT * FROM webauthn_challenges WHERE challenge_hash = ? AND purpose = 'login'")
    .bind(challengeHash)
    .first<{ id: string; expires_at: string; used_at: string | null }>();

  if (!challengeRow || challengeRow.used_at !== null || challengeRow.expires_at <= nowIso) {
    return { ok: false, statusCode: 401, error: "Desafío de acceso expirado o ya utilizado." };
  }

  const cred = await db
    .prepare("SELECT * FROM webauthn_credentials WHERE credential_id = ?")
    .bind(input.credentialId)
    .first<{ id: string; user_id: string; public_key_jwk: string }>();

  if (!cred) return { ok: false, statusCode: 401, error: "No reconocemos este dispositivo." };

  const clientBytes = base64UrlToBytes(input.clientDataJSON);
  const authBytes = base64UrlToBytes(input.authenticatorData);
  const sigBytes = base64UrlToBytes(input.signature);
  if (!clientBytes || !authBytes || !sigBytes) {
    return { ok: false, statusCode: 400, error: "Datos de firma inválidos." };
  }

  let clientData: { type?: string; challenge?: string; origin?: string };
  try {
    clientData = JSON.parse(new TextDecoder().decode(clientBytes));
  } catch {
    return { ok: false, statusCode: 400, error: "clientDataJSON inválido." };
  }

  if (
    clientData.type !== "webauthn.get" ||
    clientData.challenge !== input.challenge ||
    clientData.origin !== input.expectedOrigin
  ) {
    return { ok: false, statusCode: 401, error: "Verificación WebAuthn rechazada." };
  }

  const rawSig = derEcdsaToRawP256(sigBytes);
  if (!rawSig) return { ok: false, statusCode: 401, error: "Firma ECDSA inválida." };

  const clientHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", clientBytes as unknown as BufferSource)
  );
  const signedData = new Uint8Array(authBytes.length + clientHash.length);
  signedData.set(authBytes, 0);
  signedData.set(clientHash, authBytes.length);

  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(cred.public_key_jwk) as JsonWebKey,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"]
  );
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    rawSig as unknown as BufferSource,
    signedData
  );
  if (!ok) return { ok: false, statusCode: 401, error: "No se pudo verificar la firma del dispositivo." };

  const consumed = await db
    .prepare("UPDATE webauthn_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL")
    .bind(nowIso, challengeRow.id)
    .run();
  if (consumed.meta.changes !== 1) {
    return { ok: false, statusCode: 401, error: "Desafío ya consumido." };
  }

  const session = await createSessionForUser(db, cred.user_id, nowIso);
  return { ok: true, userId: cred.user_id, ...session };
}
