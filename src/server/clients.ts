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
import { readHostSettings } from "./bookings";
import { localDateTimeToUtc, parseTimeToMinutes } from "./timezone";
import type { AppEnv, DbLike, SessionTypeRecord } from "./types";

const CLAIM_TOKEN_TTL_HOURS = 72;

export async function recordAdminAudit(
  db: DbLike,
  params: {
    adminEmail: string;
    action: string;
    targetType: string;
    targetId: string;
    details?: Record<string, unknown>;
    nowIso?: string;
  }
): Promise<void> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO admin_audit_log (id, admin_email, action, target_type, target_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId("aud"),
      params.adminEmail,
      params.action,
      params.targetType,
      params.targetId,
      JSON.stringify(params.details ?? {}),
      nowIso
    )
    .run();
}

export interface CreateManualClientInput {
  alias: string;
  email?: string;
  telegramHandle?: string;
  timezone?: string;
  limitsNotes?: string;
  paidAt: string;
  amountMinor: number;
  currency?: string;
  mode: "credit" | "appointment";
  note?: string;
  appointment?: {
    sessionTypeId: string;
    dateLocal: string;
    startTimeLocal: string;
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
    const startDt = localDateTimeToUtc(appt.dateLocal, startMin, host.hostTimezone);
    const endDt = new Date(startDt.getTime() + st.duration_minutes * 60_000);

    bookingId = randomId("bk_man");
    const statusTokenHash = await sha256Hex(generateSecureToken(24));
    await db
      .prepare(
        `INSERT INTO bookings (
           id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
           status, code_hash, code_hint, status_token_hash, hold_expires_at,
           expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
           visitor_timezone, matched_amount_minor, matched_currency, user_id,
           confirmed_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 'confirmed', NULL, 'MN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
       (id, user_id, booking_id, paid_at, amount_minor, currency, is_credit, note, created_by_admin, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      paymentId,
      userId,
      bookingId,
      input.paidAt.trim(),
      amountMinor,
      currency,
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

export async function listManualClientsAndAudit(db: DbLike) {
  const [clients, payments, audit] = await Promise.all([
    db
      .prepare(
        `SELECT id, alias, email, telegram_handle, timezone, created_at
         FROM users
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all(),
    db
      .prepare(
        `SELECT id, user_id, booking_id, paid_at, amount_minor, currency, is_credit, note, created_by_admin, created_at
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
