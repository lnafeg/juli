import { generateSecureToken, randomId, sha256Hex } from "./crypto";
import { readHostSettings } from "./host-settings";
import { localDateTimeToUtc, parseTimeToMinutes } from "./timezone";
import type { DbLike, SessionTypeRecord } from "./types";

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

/**
 * Atomically redeems an unused manual credit to a confirmed manual appointment.
 * Guarantees a credit can NEVER be spent twice (even under concurrent calls).
 */
export async function redeemManualCreditToBooking(
  db: DbLike,
  input: {
    paymentId: string;
    sessionTypeId: string;
    dateLocal: string;
    startTimeLocal: string;
    adminEmail: string;
    nowIso?: string;
  }
): Promise<
  | { ok: true; bookingId: string; paymentId: string }
  | { ok: false; statusCode: 400 | 404 | 409; error: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();

  const payment = await db
    .prepare("SELECT * FROM manual_payments WHERE id = ?")
    .bind(input.paymentId)
    .first<{
      id: string;
      user_id: string;
      booking_id: string | null;
      amount_minor: number;
      currency: string;
      is_credit: number;
      redeemed_at: string | null;
    }>();

  if (!payment) {
    return { ok: false, statusCode: 404, error: "Pago o crédito manual no encontrado." };
  }
  if (payment.is_credit !== 1 || payment.redeemed_at !== null || payment.booking_id !== null) {
    return {
      ok: false,
      statusCode: 409,
      error: "Este crédito manual ya fue utilizado y no puede gastarse dos veces.",
    };
  }

  const st = await db
    .prepare("SELECT * FROM session_types WHERE id = ?")
    .bind(input.sessionTypeId)
    .first<SessionTypeRecord>();
  if (!st) return { ok: false, statusCode: 404, error: "Tipo de sesión no encontrado." };

  let startMin: number;
  try {
    startMin = parseTimeToMinutes(input.startTimeLocal);
  } catch {
    return { ok: false, statusCode: 400, error: "Hora inválida (HH:MM)." };
  }

  const host = await readHostSettings(db);
  const startDt = localDateTimeToUtc(input.dateLocal, startMin, host.hostTimezone);
  const endDt = new Date(startDt.getTime() + st.duration_minutes * 60_000);
  const bookingId = randomId("bk_man");
  const statusTokenHash = await sha256Hex(generateSecureToken(24));

  const user = await db
    .prepare("SELECT timezone FROM users WHERE id = ?")
    .bind(payment.user_id)
    .first<{ timezone: string }>();

  const claimCreditStmt = db
    .prepare(
      `UPDATE manual_payments
       SET is_credit = 0, redeemed_at = ?
       WHERE id = ? AND is_credit = 1 AND redeemed_at IS NULL AND booking_id IS NULL`
    )
    .bind(nowIso, payment.id);

  const insertBookingStmt = db
    .prepare(
      `INSERT INTO bookings (
         id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
         status, code_hash, code_hint, status_token_hash, hold_expires_at,
         expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
         visitor_timezone, matched_amount_minor, matched_currency, payment_source, user_id,
         confirmed_at, created_at, updated_at
       )
       SELECT
         ?, ?, ?, ?, ?,
         'confirmed', NULL, 'CR', ?, ?,
         ?, ?, ?, ?,
         ?, ?, ?, 'manual_admin', ?,
         ?, ?, ?
       WHERE EXISTS (
         SELECT 1 FROM manual_payments WHERE id = ? AND redeemed_at = ? AND booking_id IS NULL
       )`
    )
    .bind(
      bookingId,
      st.id,
      startDt.toISOString(),
      endDt.toISOString(),
      input.dateLocal,
      statusTokenHash,
      nowIso,
      st.throne_item_name,
      st.throne_item_url,
      payment.amount_minor,
      payment.currency,
      user?.timezone || host.hostTimezone,
      payment.amount_minor,
      payment.currency,
      payment.user_id,
      nowIso,
      nowIso,
      nowIso,
      payment.id,
      nowIso
    );

  const linkCreditStmt = db
    .prepare(
      `UPDATE manual_payments
       SET booking_id = ?
       WHERE id = ? AND redeemed_at = ? AND booking_id IS NULL`
    )
    .bind(bookingId, payment.id, nowIso);

  const results = await db.batch([claimCreditStmt, insertBookingStmt, linkCreditStmt]);
  if ((results[0]?.meta?.changes ?? 0) !== 1 || (results[1]?.meta?.changes ?? 0) !== 1) {
    return {
      ok: false,
      statusCode: 409,
      error: "Este crédito manual ya fue canjeado en otra operación.",
    };
  }

  await recordAdminAudit(db, {
    adminEmail: input.adminEmail,
    action: "redeem_manual_credit",
    targetType: "manual_payment",
    targetId: payment.id,
    details: { bookingId, dateLocal: input.dateLocal, startTimeLocal: input.startTimeLocal },
    nowIso,
  });

  return { ok: true, bookingId, paymentId: payment.id };
}
