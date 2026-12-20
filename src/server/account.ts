import {
  generateSecureToken,
  randomId,
  sha256Hex,
  timingSafeEqual,
} from "./crypto";
import { enqueueNotification } from "./outbox";
import type { AppEnv, BookingRecord, DbLike, UserProfileDTO } from "./types";

export const SESSION_COOKIE_NAME = "gj_session";
const MAGIC_LINK_TTL_MINUTES = 15;
const SESSION_TTL_DAYS = 14;

export function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function sanitizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) || trimmed.length > 160) {
    return null;
  }
  return trimmed;
}

export function sanitizeTelegram(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
  if (!/^@[A-Za-z0-9_]{3,40}$/.test(normalized)) return null;
  return normalized;
}

export async function verifyConfirmedBookingOwnership(
  db: DbLike,
  bookingId: string,
  statusToken: string
): Promise<
  { ok: true; booking: BookingRecord } | { ok: false; statusCode: 401 | 403 | 404; error: string }
> {
  const booking = await db
    .prepare("SELECT * FROM bookings WHERE id = ?")
    .bind(bookingId)
    .first<BookingRecord>();

  if (!booking) {
    return { ok: false, statusCode: 404, error: "Reserva no encontrada." };
  }

  const providedHash = await sha256Hex(statusToken);
  if (!timingSafeEqual(providedHash, booking.status_token_hash)) {
    return { ok: false, statusCode: 401, error: "No tenés permiso para vincular esta reserva." };
  }

  if (booking.status !== "confirmed" && booking.status !== "completed") {
    return {
      ok: false,
      statusCode: 403,
      error: "El acceso personal se habilita recién cuando tu pago en Throne está confirmado.",
    };
  }

  return { ok: true, booking };
}

export async function createSessionForUser(
  db: DbLike,
  userId: string,
  nowIso: string
): Promise<{ rawSessionToken: string; expiresAt: string }> {
  const rawSessionToken = generateSecureToken(32);
  const sessionHash = await sha256Hex(rawSessionToken);
  const expiresAt = new Date(Date.parse(nowIso) + SESSION_TTL_DAYS * 86_400_000).toISOString();

  await db
    .prepare(
      `INSERT INTO user_sessions (id, session_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(randomId("ses"), sessionHash, userId, expiresAt, nowIso)
    .run();

  return { rawSessionToken, expiresAt };
}

export function buildSessionCookie(rawSessionToken: string, secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawSessionToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_DAYS * 86400}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function buildClearSessionCookie(secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export async function requestPostPaymentMagicLink(
  db: DbLike,
  env: AppEnv,
  input: {
    bookingId: string;
    statusToken: string;
    email: string;
    alias?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; expiresAt: string; devMagicToken?: string }
  | { ok: false; statusCode: 400 | 401 | 403 | 404; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const email = sanitizeEmail(input.email);
  if (!email) {
    return {
      ok: false,
      statusCode: 400,
      error: "Ingresá un email válido para recibir el enlace mágico.",
    };
  }

  const check = await verifyConfirmedBookingOwnership(db, input.bookingId, input.statusToken);
  if (!check.ok) return check;

  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(Date.parse(nowIso) + MAGIC_LINK_TTL_MINUTES * 60_000).toISOString();
  const alias = sanitizeShortText(input.alias, 60) || "Sumiso";
  const telegram = sanitizeTelegram(input.telegramHandle);
  const tz = sanitizeShortText(input.timezone, 64) || check.booking.visitor_timezone || "UTC";
  const limits = sanitizeShortText(input.limitsNotes, 600);

  const existingUser = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();

  await db
    .prepare(
      `INSERT INTO magic_link_tokens
       (id, token_hash, booking_id, user_id, email, pending_alias, pending_telegram, pending_timezone, pending_limits_notes, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId("mlt"),
      tokenHash,
      check.booking.id,
      existingUser?.id ?? null,
      email,
      alias,
      telegram,
      tz,
      limits,
      expiresAt,
      nowIso
    )
    .run();

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  const magicUrl = `${baseUrl}/mi-acceso/?magic_token=${encodeURIComponent(rawToken)}`;

  await enqueueNotification(db, {
    channel: "email_magic_link",
    eventKey: `ml:${tokenHash.slice(0, 24)}`,
    nowIso,
    payload: {
      to: email,
      magicUrl,
      expiresMinutes: MAGIC_LINK_TTL_MINUTES,
    },
  });

  return {
    ok: true,
    expiresAt,
    ...(env.ALLOW_DEV_ADMIN_BYPASS === "true" ? { devMagicToken: rawToken } : {}),
  };
}

export async function consumeMagicLink(
  db: DbLike,
  rawToken: string,
  nowIso = new Date().toISOString()
): Promise<
  | { ok: true; userId: string; rawSessionToken: string; expiresAt: string }
  | { ok: false; statusCode: 400 | 401; error: string }
> {
  if (!rawToken || rawToken.length < 16) {
    return { ok: false, statusCode: 400, error: "Enlace mágico inválido." };
  }

  const tokenHash = await sha256Hex(rawToken.trim());
  const row = await db
    .prepare("SELECT * FROM magic_link_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{
      id: string;
      booking_id: string;
      user_id: string | null;
      email: string;
      pending_alias: string | null;
      pending_telegram: string | null;
      pending_timezone: string | null;
      pending_limits_notes: string | null;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.used_at !== null || row.expires_at <= nowIso) {
    return { ok: false, statusCode: 401, error: "Este enlace mágico ya fue usado o expiró." };
  }

  const consume = await db
    .prepare(
      `UPDATE magic_link_tokens
       SET used_at = ?
       WHERE id = ? AND used_at IS NULL AND expires_at > ?`
    )
    .bind(nowIso, row.id, nowIso)
    .run();

  if (consume.meta.changes !== 1) {
    return { ok: false, statusCode: 401, error: "Este enlace mágico ya fue consumido." };
  }

  let userId = row.user_id;
  if (!userId) {
    const existingByEmail = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(row.email)
      .first<{ id: string }>();

    if (existingByEmail) {
      userId = existingByEmail.id;
    } else {
      userId = randomId("usr");
      await db
        .prepare(
          `INSERT INTO users (id, alias, email, telegram_handle, timezone, limits_notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          userId,
          row.pending_alias || "Sumiso",
          row.email,
          row.pending_telegram,
          row.pending_timezone || "UTC",
          row.pending_limits_notes || "",
          nowIso,
          nowIso
        )
        .run();
    }
  }

  await db
    .prepare("UPDATE bookings SET user_id = ?, updated_at = ? WHERE id = ?")
    .bind(userId, nowIso, row.booking_id)
    .run();

  const session = await createSessionForUser(db, userId, nowIso);
  return { ok: true, userId, ...session };
}

export async function getAuthenticatedUserId(
  db: DbLike,
  rawSessionToken: string | null,
  nowIso = new Date().toISOString()
): Promise<string | null> {
  if (!rawSessionToken) return null;
  const hash = await sha256Hex(rawSessionToken);
  const row = await db
    .prepare("SELECT user_id FROM user_sessions WHERE session_hash = ? AND expires_at > ?")
    .bind(hash, nowIso)
    .first<{ user_id: string }>();
  return row?.user_id ?? null;
}

export async function getUserProfile(
  db: DbLike,
  userId: string
): Promise<UserProfileDTO | null> {
  const user = await db
    .prepare("SELECT * FROM users WHERE id = ?")
    .bind(userId)
    .first<{
      id: string;
      alias: string;
      email: string | null;
      telegram_handle: string | null;
      timezone: string;
      limits_notes: string;
      created_at: string;
    }>();

  if (!user) return null;

  const credCount = await db
    .prepare("SELECT COUNT(*) AS cnt FROM webauthn_credentials WHERE user_id = ?")
    .bind(userId)
    .first<{ cnt: number }>();

  return {
    id: user.id,
    alias: user.alias,
    email: user.email,
    telegramHandle: user.telegram_handle,
    timezone: user.timezone,
    limitsNotes: user.limits_notes,
    passkeyCount: Number(credCount?.cnt ?? 0),
    createdAt: user.created_at,
  };
}

export async function updateUserProfile(
  db: DbLike,
  userId: string,
  patch: {
    alias?: unknown;
    email?: unknown;
    telegramHandle?: unknown;
    timezone?: unknown;
    limitsNotes?: unknown;
  },
  nowIso = new Date().toISOString()
): Promise<{ ok: true; profile: UserProfileDTO } | { ok: false; statusCode: 400 | 404; error: string }> {
  const existing = await getUserProfile(db, userId);
  if (!existing) return { ok: false, statusCode: 404, error: "Cuenta no encontrada." };

  const alias = patch.alias !== undefined ? sanitizeShortText(patch.alias, 60) : existing.alias;
  if (!alias) return { ok: false, statusCode: 400, error: "El alias no puede quedar vacío." };

  let email = existing.email;
  if (patch.email !== undefined) {
    if (patch.email === "" || patch.email === null) {
      email = null;
    } else {
      const parsed = sanitizeEmail(patch.email);
      if (!parsed) return { ok: false, statusCode: 400, error: "Email inválido." };
      email = parsed;
    }
  }

  const telegram =
    patch.telegramHandle !== undefined
      ? patch.telegramHandle === "" || patch.telegramHandle === null
        ? null
        : sanitizeTelegram(patch.telegramHandle)
      : existing.telegramHandle;

  const timezone =
    patch.timezone !== undefined
      ? sanitizeShortText(patch.timezone, 64) || existing.timezone
      : existing.timezone;

  const limitsNotes =
    patch.limitsNotes !== undefined
      ? sanitizeShortText(patch.limitsNotes, 600)
      : existing.limitsNotes;

  await db
    .prepare(
      `UPDATE users
       SET alias = ?, email = ?, telegram_handle = ?, timezone = ?, limits_notes = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(alias, email, telegram, timezone, limitsNotes, nowIso, userId)
    .run();

  const updated = await getUserProfile(db, userId);
  return { ok: true, profile: updated! };
}

export async function deleteUserAccount(db: DbLike, userId: string): Promise<void> {
  await db.batch([
    db.prepare("UPDATE bookings SET user_id = NULL WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM webauthn_credentials WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM webauthn_challenges WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM magic_link_tokens WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
}
