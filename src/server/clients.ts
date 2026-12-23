import {
  generateSecureToken,
  randomId,
  sha256Hex,
} from "./crypto";
import {
  createSessionForUser,
  sanitizeEmail,
  sanitizeShortText,
  sanitizeTelegram,
} from "./account";
import { readHostSettings } from "./host-settings";
import { recordAdminAudit, redeemManualCreditToBooking } from "./manual-credits";
import { isValidIanaTimeZone, localDateTimeToUtc, parseTimeToMinutes } from "./timezone";
import type { AppEnv, DbLike, SessionTypeRecord } from "./types";

export { recordAdminAudit, redeemManualCreditToBooking };

const CLAIM_TOKEN_TTL_HOURS = 72;

export interface CreateManualClientInput {
  alias: string;
  email?: string;
  telegramHandle?: string;
  timezone?: string;
  limitsNotes?: string;
  paidAt: string;
  amountMinor: number;
  currency?: string;
  paymentOrigin?: string;
  mode: "credit" | "appointment";
  initialPaid?: boolean;
  note?: string;
  appointment?: {
    sessionTypeId: string;
    dateLocal: string;
    startTimeLocal: string;
    timezone?: string;
  };
  adminEmail: string;
  nowIso?: string;
}

export async function createManualClientWithPayment(
  db: DbLike,
  env: Partial<AppEnv>,
  input: CreateManualClientInput
): Promise<
  | {
      ok: true;
      userId: string;
      paymentId: string;
      bookingId: string | null;
      claimToken: string;
      claimUrl: string;
      claimExpiresAt: string;
    }
  | { ok: false; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const alias = sanitizeShortText(input.alias, 60);
  if (!alias) return { ok: false, error: "Ingresá un alias para el cliente." };

  const email = sanitizeEmail(input.email);
  const telegram = sanitizeTelegram(input.telegramHandle);
  const timezone = sanitizeShortText(input.timezone, 64) || "America/Argentina/Buenos_Aires";
  const limitsNotes = sanitizeShortText(input.limitsNotes, 600);
  const paymentOrigin = sanitizeShortText(input.paymentOrigin, 80);
  const note = sanitizeShortText(input.note, 400);
  const currency = (input.currency || "EUR").trim().toUpperCase().slice(0, 8);
  const amountMinor = Math.round(Number(input.amountMinor));

  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return { ok: false, error: "El importe pagado debe ser mayor a 0." };
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test((input.paidAt || "").trim())) {
    return { ok: false, error: "Indicá una fecha de pago válida (YYYY-MM-DD)." };
  }

  let userId: string | null = null;
  if (email) {
    const existing = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(email)
      .first<{ id: string }>();
    if (existing) userId = existing.id;
  }

  if (!userId) {
    userId = randomId("usr");
    await db
      .prepare(
        `INSERT INTO users (id, alias, email, telegram_handle, timezone, limits_notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(userId, alias, email, telegram, timezone, limitsNotes, nowIso, nowIso)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE users
         SET alias = ?, telegram_handle = COALESCE(?, telegram_handle), timezone = ?,
             limits_notes = CASE WHEN ? != '' THEN ? ELSE limits_notes END, updated_at = ?
         WHERE id = ?`
      )
      .bind(alias, telegram, timezone, limitsNotes, limitsNotes, nowIso, userId)
      .run();
  }

  if (input.initialPaid) {
    await db
      .prepare(
        `UPDATE users
         SET initial_paid_at = COALESCE(initial_paid_at, ?),
             initial_paid_note = CASE WHEN initial_paid_note = '' THEN ? ELSE initial_paid_note END,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(nowIso, note || "Marcado al registrar cliente", nowIso, userId)
      .run();
  }

  let bookingId: string | null = null;
  if (input.mode === "appointment") {
    const appt = input.appointment;
    if (!appt?.sessionTypeId || !appt.dateLocal || !appt.startTimeLocal) {
      return { ok: false, error: "Faltan sesión, fecha u hora para asignar la cita." };
    }
    const st = await db
      .prepare("SELECT * FROM session_types WHERE id = ?")
      .bind(appt.sessionTypeId)
      .first<SessionTypeRecord>();
    if (!st) return { ok: false, error: "Tipo de sesión no encontrado." };

    let startMin: number;
    try {
      startMin = parseTimeToMinutes(appt.startTimeLocal);
    } catch {
      return { ok: false, error: "Hora de cita inválida (HH:MM)." };
    }

    const host = await readHostSettings(db);
    const dateZone = await db
      .prepare(
        `SELECT host_timezone FROM date_exceptions
         WHERE date_ar = ? AND is_closed = 0 AND host_timezone IS NOT NULL
         ORDER BY CASE WHEN session_type_id = ? THEN 0 ELSE 1 END
         LIMIT 1`
      )
      .bind(appt.dateLocal, st.id)
      .first<{ host_timezone: string }>();
    const apptTimezone =
      appt.timezone && isValidIanaTimeZone(appt.timezone)
        ? appt.timezone
        : dateZone?.host_timezone && isValidIanaTimeZone(dateZone.host_timezone)
          ? dateZone.host_timezone
          : host.hostTimezone;
    const startDt = localDateTimeToUtc(appt.dateLocal, startMin, apptTimezone);
    const endDt = new Date(startDt.getTime() + st.duration_minutes * 60_000);

    bookingId = randomId("bk_man");
    const statusTokenHash = await sha256Hex(generateSecureToken(24));
    await db
      .prepare(
        `INSERT INTO bookings (
           id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
           status, code_hash, code_hint, status_token_hash, hold_expires_at,
           expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
           visitor_timezone, matched_amount_minor, matched_currency, payment_source, user_id,
           confirmed_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 'confirmed', NULL, 'MN', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual_admin', ?, ?, ?, ?)`
      )
      .bind(
        bookingId,
        st.id,
        startDt.toISOString(),
        endDt.toISOString(),
        appt.dateLocal,
        statusTokenHash,
        nowIso,
        st.throne_item_name,
        st.throne_item_url,
        amountMinor,
        currency,
        timezone,
        amountMinor,
        currency,
        userId,
        nowIso,
        nowIso,
        nowIso
      )
      .run();
  }

  const paymentId = randomId("mpay");
  await db
    .prepare(
      `INSERT INTO manual_payments
       (id, user_id, booking_id, paid_at, amount_minor, currency, payment_origin, is_credit, note, created_by_admin, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      paymentId,
      userId,
      bookingId,
      input.paidAt.trim(),
      amountMinor,
      currency,
      paymentOrigin,
      input.mode === "credit" ? 1 : 0,
      note,
      input.adminEmail,
      nowIso
    )
    .run();

  const claim = await generateClientClaimLink(db, env, {
    userId,
    adminEmail: input.adminEmail,
    nowIso,
  });

  await recordAdminAudit(db, {
    adminEmail: input.adminEmail,
    action: "create_manual_client",
    targetType: "user",
    targetId: userId,
    details: {
      paymentId,
      bookingId,
      mode: input.mode,
      amountMinor,
      currency,
      paymentOrigin,
      paidAt: input.paidAt.trim(),
    },
    nowIso,
  });

  return {
    ok: true,
    userId,
    paymentId,
    bookingId,
    claimToken: claim.claimToken,
    claimUrl: claim.claimUrl,
    claimExpiresAt: claim.expiresAt,
  };
}

export async function generateClientClaimLink(
  db: DbLike,
  env: Partial<AppEnv>,
  params: { userId: string; adminEmail: string; nowIso?: string }
): Promise<{ claimToken: string; claimUrl: string; expiresAt: string }> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.parse(nowIso) + CLAIM_TOKEN_TTL_HOURS * 3_600_000
  ).toISOString();

  await db
    .prepare(
      `INSERT INTO account_claim_tokens (id, token_hash, user_id, expires_at, created_by_admin, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(randomId("clm"), tokenHash, params.userId, expiresAt, params.adminEmail, nowIso)
    .run();

  await recordAdminAudit(db, {
    adminEmail: params.adminEmail,
    action: "generate_claim_link",
    targetType: "user",
    targetId: params.userId,
    details: { expiresAt },
    nowIso,
  });

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  return {
    claimToken: rawToken,
    claimUrl: `${baseUrl}/mi-acceso/?claim_token=${encodeURIComponent(rawToken)}`,
    expiresAt,
  };
}

export async function consumeClientClaimToken(
  db: DbLike,
  rawToken: string,
  nowIso = new Date().toISOString()
): Promise<
  | { ok: true; userId: string; rawSessionToken: string; expiresAt: string }
  | { ok: false; statusCode: 400 | 401; error: string }
> {
  if (!rawToken || rawToken.length < 16) {
    return { ok: false, statusCode: 400, error: "Enlace de reclamación inválido." };
  }

  const tokenHash = await sha256Hex(rawToken.trim());
  const row = await db
    .prepare("SELECT * FROM account_claim_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string;
      expires_at: string;
      used_at: string | null;
    }>();

  if (!row || row.used_at !== null || row.expires_at <= nowIso) {
    return {
      ok: false,
      statusCode: 401,
      error: "Este enlace de reclamación ya fue usado o expiró.",
    };
  }

  const consumed = await db
    .prepare(
      `UPDATE account_claim_tokens
       SET used_at = ?
       WHERE id = ? AND used_at IS NULL AND expires_at > ?`
    )
    .bind(nowIso, row.id, nowIso)
    .run();

  if (consumed.meta.changes !== 1) {
    return { ok: false, statusCode: 401, error: "Este enlace ya fue consumido." };
  }

  const session = await createSessionForUser(db, row.user_id, nowIso);
  return { ok: true, userId: row.user_id, ...session };
}

export async function setClientInitialPaid(
  db: DbLike,
  params: {
    userId: string;
    paid: boolean;
    note?: string;
    adminEmail: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; userId: string; initialPaidAt: string | null }
  | { ok: false; statusCode: 400 | 404; error: string }
> {
  const cleanUserId = (params.userId || "").trim();
  if (!cleanUserId) {
    return { ok: false, statusCode: 400, error: "Falta el ID del cliente." };
  }
  const existing = await db
    .prepare("SELECT id FROM users WHERE id = ?")
    .bind(cleanUserId)
    .first<{ id: string }>();
  if (!existing) {
    return { ok: false, statusCode: 404, error: "Cliente no encontrado." };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const nextPaidAt = params.paid ? nowIso : null;
  const nextNote = params.paid ? sanitizeShortText(params.note, 200) : "";

  await db
    .prepare(
      `UPDATE users
       SET initial_paid_at = ?, initial_paid_note = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(nextPaidAt, nextNote, nowIso, cleanUserId)
    .run();

  await recordAdminAudit(db, {
    adminEmail: params.adminEmail,
    action: "set_initial_paid",
    targetType: "user",
    targetId: cleanUserId,
    details: { paid: params.paid },
    nowIso,
  });

  return { ok: true, userId: cleanUserId, initialPaidAt: nextPaidAt };
}

export async function mergeClientAccounts(
  db: DbLike,
  params: {
    sourceUserId: string;
    targetUserId: string;
    adminEmail: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; targetUserId: string; mergedFromUserId: string }
  | { ok: false; statusCode: 400 | 404; error: string }
> {
  const sourceId = (params.sourceUserId || "").trim();
  const targetId = (params.targetUserId || "").trim();
  if (!sourceId || !targetId) {
    return { ok: false, statusCode: 400, error: "Elegí las dos fichas para vincular." };
  }
  if (sourceId === targetId) {
    return { ok: false, statusCode: 400, error: "Elegí dos fichas distintas." };
  }

  type MergeUserRow = {
    id: string;
    email: string | null;
    telegram_handle: string | null;
    limits_notes: string;
    initial_paid_at: string | null;
    initial_paid_note: string;
  };
  const [source, target] = await Promise.all([
    db
      .prepare(
        "SELECT id, email, telegram_handle, limits_notes, initial_paid_at, initial_paid_note FROM users WHERE id = ?"
      )
      .bind(sourceId)
      .first<MergeUserRow>(),
    db
      .prepare(
        "SELECT id, email, telegram_handle, limits_notes, initial_paid_at, initial_paid_note FROM users WHERE id = ?"
      )
      .bind(targetId)
      .first<MergeUserRow>(),
  ]);

  if (!source || !target) {
    return { ok: false, statusCode: 404, error: "Una de las fichas no existe." };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const mergedInitialPaidAt =
    source.initial_paid_at && target.initial_paid_at
      ? source.initial_paid_at < target.initial_paid_at
        ? source.initial_paid_at
        : target.initial_paid_at
      : target.initial_paid_at || source.initial_paid_at;
  const mergedInitialNote = target.initial_paid_note || source.initial_paid_note || "";
  const mergedTelegram = target.telegram_handle || source.telegram_handle || null;
  const mergedEmail = target.email || source.email || null;
  const mergedLimits =
    target.limits_notes && source.limits_notes && target.limits_notes !== source.limits_notes
      ? `${target.limits_notes}\n${source.limits_notes}`.slice(0, 600)
      : target.limits_notes || source.limits_notes || "";

  // Clear unique email on source before copying it to target (avoid UNIQUE conflict)
  await db.batch([
    db.prepare("UPDATE users SET email = NULL WHERE id = ?").bind(sourceId),
    db
      .prepare(
        `UPDATE users
         SET email = ?, telegram_handle = ?, limits_notes = ?,
             initial_paid_at = ?, initial_paid_note = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(mergedEmail, mergedTelegram, mergedLimits, mergedInitialPaidAt, mergedInitialNote, nowIso, targetId),
    db.prepare("UPDATE bookings SET user_id = ?, updated_at = ? WHERE user_id = ?").bind(targetId, nowIso, sourceId),
    db.prepare("UPDATE manual_payments SET user_id = ? WHERE user_id = ?").bind(targetId, sourceId),
    db.prepare("UPDATE webauthn_credentials SET user_id = ? WHERE user_id = ?").bind(targetId, sourceId),
    db.prepare("UPDATE account_claim_tokens SET user_id = ? WHERE user_id = ?").bind(targetId, sourceId),
    db.prepare("UPDATE magic_link_tokens SET user_id = ? WHERE user_id = ?").bind(targetId, sourceId),
    db.prepare("UPDATE user_sessions SET user_id = ? WHERE user_id = ?").bind(targetId, sourceId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(sourceId),
  ]);

  await recordAdminAudit(db, {
    adminEmail: params.adminEmail,
    action: "merge_clients",
    targetType: "user",
    targetId: targetId,
    details: { mergedFromUserId: sourceId },
    nowIso,
  });

  return { ok: true, targetUserId: targetId, mergedFromUserId: sourceId };
}

export async function listManualClientsAndAudit(db: DbLike) {
  const [clients, payments, audit] = await Promise.all([
    db
      .prepare(
        `SELECT id, alias, email, telegram_handle, timezone, initial_paid_at, initial_paid_note, created_at
         FROM users
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(),
    db
      .prepare(
        `SELECT id, user_id, booking_id, paid_at, amount_minor, currency, payment_origin, is_credit, redeemed_at, note, created_by_admin, created_at
         FROM manual_payments
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(),
    db
      .prepare(
        `SELECT id, admin_email, action, target_type, target_id, details_json, created_at
         FROM admin_audit_log
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(),
  ]);

  return {
    clients: clients.results,
    manualPayments: payments.results,
    auditLog: audit.results,
  };
}
