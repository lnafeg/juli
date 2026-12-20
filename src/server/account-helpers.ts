import { generateSecureToken, randomId, sha256Hex, timingSafeEqual } from "./crypto";
import type { BookingRecord, DbLike } from "./types";

export const SESSION_COOKIE_NAME = "gj_session";
export const MAGIC_LINK_TTL_MINUTES = 15;
export const SESSION_TTL_DAYS = 14;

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
      error: "La activación por reserva se habilita recién cuando tu pago en Throne está confirmado.",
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
