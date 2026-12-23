import { generateSecureToken, randomId, sha256Hex } from "./crypto";
import { enqueueNotification } from "./outbox";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionForUser,
  MAGIC_LINK_TTL_MINUTES,
  sanitizeEmail,
  sanitizeShortText,
  sanitizeTelegram,
  SESSION_COOKIE_NAME,
  verifyConfirmedBookingOwnership,
} from "./account-helpers";
import type { AppEnv, DbLike, UserProfileDTO } from "./types";

export {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionForUser,
  sanitizeEmail,
  sanitizeShortText,
  sanitizeTelegram,
  SESSION_COOKIE_NAME,
  verifyConfirmedBookingOwnership,
};

async function issueMagicLinkRecord(
  db: DbLike,
  env: AppEnv,
  params: {
    purpose: "post_payment" | "pre_booking_register" | "login";
    bookingId: string | null;
    userId: string | null;
    email: string;
    alias: string;
    telegram: string | null;
    timezone: string;
    limitsNotes: string;
    nowIso: string;
  }
): Promise<{ expiresAt: string; devMagicToken?: string }> {
  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.parse(params.nowIso) + MAGIC_LINK_TTL_MINUTES * 60_000
  ).toISOString();

  await db
    .prepare(
      `INSERT INTO magic_link_tokens
       (id, token_hash, purpose, booking_id, user_id, email, pending_alias, pending_telegram, pending_timezone, pending_limits_notes, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId("mlt"),
      tokenHash,
      params.purpose,
      params.bookingId,
      params.userId,
      params.email,
      params.alias,
      params.telegram,
      params.timezone,
      params.limitsNotes,
      expiresAt,
      params.nowIso
    )
    .run();

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  const magicUrl = `${baseUrl}/mi-acceso/?magic_token=${encodeURIComponent(rawToken)}`;

  await enqueueNotification(db, {
    channel: "email_magic_link",
    eventKey: `ml:${tokenHash.slice(0, 24)}`,
    nowIso: params.nowIso,
    payload: {
      to: params.email,
      magicUrl,
      expiresMinutes: MAGIC_LINK_TTL_MINUTES,
    },
  });

  return {
    expiresAt,
    ...(env.ALLOW_DEV_ADMIN_BYPASS === "true" ? { devMagicToken: rawToken } : {}),
  };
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
    return { ok: false, statusCode: 400, error: "Ingresá un email válido para recibir el enlace." };
  }

  const check = await verifyConfirmedBookingOwnership(db, input.bookingId, input.statusToken);
  if (!check.ok) return check;

  const existingUser = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();

  const issued = await issueMagicLinkRecord(db, env, {
    purpose: "post_payment",
    bookingId: check.booking.id,
    userId: existingUser?.id ?? null,
    email,
    alias: sanitizeShortText(input.alias, 60) || "Sumiso",
    telegram: sanitizeTelegram(input.telegramHandle),
    timezone: sanitizeShortText(input.timezone, 64) || check.booking.visitor_timezone || "UTC",
    limitsNotes: sanitizeShortText(input.limitsNotes, 600),
    nowIso,
  });

  return { ok: true, ...issued };
}

export async function requestPreBookingMagicLink(
  db: DbLike,
  env: AppEnv,
  input: {
    email: string;
    alias: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; expiresAt: string; devMagicToken?: string }
  | { ok: false; statusCode: 400; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const email = sanitizeEmail(input.email);
  const alias = sanitizeShortText(input.alias, 60);
  if (!email) return { ok: false, statusCode: 400, error: "Ingresá un email válido." };
  if (!alias) return { ok: false, statusCode: 400, error: "Elegí un alias para crear tu perfil." };

  const existingUser = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();

  const issued = await issueMagicLinkRecord(db, env, {
    purpose: "pre_booking_register",
    bookingId: null,
    userId: existingUser?.id ?? null,
    email,
    alias,
    telegram: sanitizeTelegram(input.telegramHandle),
    timezone: sanitizeShortText(input.timezone, 64) || "America/Argentina/Buenos_Aires",
    limitsNotes: sanitizeShortText(input.limitsNotes, 600),
    nowIso,
  });

  return { ok: true, ...issued };
}

export async function requestReturningLoginMagicLink(
  db: DbLike,
  env: AppEnv,
  input: { email: string; nowIso?: string }
): Promise<{ ok: true; devMagicToken?: string } | { ok: false; statusCode: 400; error: string }> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const email = sanitizeEmail(input.email);
  if (!email) return { ok: false, statusCode: 400, error: "Ingresá un email válido." };

  const existing = await db
    .prepare("SELECT id, alias, telegram_handle, timezone, limits_notes FROM users WHERE email = ?")
    .bind(email)
    .first<{
      id: string;
      alias: string;
      telegram_handle: string | null;
      timezone: string;
      limits_notes: string;
    }>();

  if (!existing) return { ok: true };

  const issued = await issueMagicLinkRecord(db, env, {
    purpose: "login",
    bookingId: null,
    userId: existing.id,
    email,
    alias: existing.alias,
    telegram: existing.telegram_handle,
    timezone: existing.timezone,
    limitsNotes: existing.limits_notes,
    nowIso,
  });

  return { ok: true, ...(issued.devMagicToken ? { devMagicToken: issued.devMagicToken } : {}) };
}

export async function findExistingUserByEmailOrTelegram(
  db: DbLike,
  email?: string | null,
  telegramHandle?: string | null
): Promise<string | null> {
  const cleanEmail = email ? sanitizeEmail(email) : null;
  if (cleanEmail) {
    const byEmail = await db
      .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1")
      .bind(cleanEmail)
      .first<{ id: string }>();
    if (byEmail?.id) return byEmail.id;
  }
  const cleanTg = telegramHandle ? sanitizeTelegram(telegramHandle) : null;
  if (cleanTg) {
    const byTg = await db
      .prepare("SELECT id FROM users WHERE LOWER(telegram_handle) = LOWER(?) LIMIT 1")
      .bind(cleanTg)
      .first<{ id: string }>();
    if (byTg?.id) return byTg.id;
  }
  return null;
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
    return { ok: false, statusCode: 400, error: "Enlace inválido." };
  }

  const tokenHash = await sha256Hex(rawToken.trim());
  const row = await db
    .prepare("SELECT * FROM magic_link_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{
      id: string;
      booking_id: string | null;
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
    return { ok: false, statusCode: 401, error: "Este enlace ya fue usado o expiró." };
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
    return { ok: false, statusCode: 401, error: "Este enlace ya fue consumido." };
  }

  let userId = row.user_id;
  if (!userId) {
    const existingId = await findExistingUserByEmailOrTelegram(
      db,
      row.email,
      row.pending_telegram
    );

    if (existingId) {
      userId = existingId;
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

  if (row.booking_id) {
    await db
      .prepare("UPDATE bookings SET user_id = ?, updated_at = ? WHERE id = ?")
      .bind(userId, nowIso, row.booking_id)
      .run();
  }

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

  const [initialRow, credCount, confirmedBooking, manualPay] = await Promise.all([
    db
      .prepare("SELECT initial_paid_at FROM users WHERE id = ?")
      .bind(userId)
      .first<{ initial_paid_at?: string | null }>()
      .catch(() => null),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM webauthn_credentials WHERE user_id = ?")
      .bind(userId)
      .first<{ cnt: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM bookings WHERE user_id = ? AND status IN ('confirmed', 'completed')"
      )
      .bind(userId)
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM manual_payments WHERE user_id = ?")
      .bind(userId)
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 })),
  ]);

  const initialPaidAt = initialRow?.initial_paid_at ?? null;
  const initialPaid = Boolean(initialPaidAt);

  return {
    id: user.id,
    alias: user.alias,
    email: user.email,
    telegramHandle: user.telegram_handle,
    timezone: user.timezone,
    limitsNotes: user.limits_notes,
    passkeyCount: Number(credCount?.cnt ?? 0),
    hasVerifiedPayment:
      initialPaid || Number(confirmedBooking?.cnt ?? 0) > 0 || Number(manualPay?.cnt ?? 0) > 0,
    initialPaid,
    initialPaidAt,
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
    if (patch.email === "" || patch.email === null) email = null;
    else {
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
    patch.limitsNotes !== undefined ? sanitizeShortText(patch.limitsNotes, 600) : existing.limitsNotes;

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
    db.prepare("DELETE FROM account_claim_tokens WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM manual_payments WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
}
