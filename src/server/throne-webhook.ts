import { extractBookingCode, randomId, sha256Hex, verifyThroneEd25519 } from "./crypto";
import { expireStaleHolds, formatMinorAmount } from "./bookings";
import { enqueueNotification } from "./outbox";
import { utcToArgentinaTimeStr } from "./timezone";
import type {
  AppEnv,
  BookingRecord,
  DbLike,
  SessionTypeRecord,
  ThroneWebhookEnvelope,
} from "./types";

const SUPPORTED_THRONE_EVENTS = new Set([
  "gift_purchased",
  "contribution_purchased",
  "gift_crowdfunded",
]);

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function parseAmountMinor(raw: number | string | null | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw.trim())) {
    const n = Number(raw.trim());
    if (Number.isFinite(n) && n > 0) {
      return Math.round(n);
    }
  }
  return null;
}

export interface ProcessThroneWebhookInput {
  rawBody: string;
  signatureHex: string | null;
  timestampHeader: string | null;
  nowIso?: string;
}

export interface ProcessThroneWebhookResult {
  statusCode: number;
  body: {
    ok: boolean;
    status: "confirmed" | "manual_review" | "duplicate" | "ignored" | "rejected";
    eventId?: string;
    bookingId?: string;
    reason?: string;
  };
}

/**
 * Processes an incoming Throne webhook:
 * 1. Verifies Ed25519 over `${timestamp}.${rawBody}` + replay window.
 * 2. Deduplicates strictly by `event_id`.
 * 3. Correlates booking ONLY via explicit single-use code hash + item + amount + currency.
 * 4. NEVER confirms solely by amount; any missing code or mismatch goes to `manual_review`.
 * 5. Enqueues minimal Telegram notification via outbox (failures never revert confirmation).
 */
export async function processThroneWebhook(
  db: DbLike,
  env: AppEnv,
  input: ProcessThroneWebhookInput
): Promise<ProcessThroneWebhookResult> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowSeconds = Math.floor(Date.parse(nowIso) / 1000);
  const maxSkewSeconds = Number.parseInt(env.THRONE_WEBHOOK_MAX_SKEW_SECONDS || "300", 10) || 300;

  // 1. Cryptographic Ed25519 verification on `${timestamp}.${rawBody}`
  const sigCheck = await verifyThroneEd25519({
    rawBody: input.rawBody,
    signatureHex: input.signatureHex,
    timestampHeader: input.timestampHeader,
    publicKeyHex: env.THRONE_PUBLIC_KEY_HEX,
    nowSeconds,
    maxSkewSeconds,
  });

  if (!sigCheck.valid || !sigCheck.timestamp) {
    return {
      statusCode: 401,
      body: { ok: false, status: "rejected", reason: sigCheck.reason || "invalid_signature" },
    };
  }

  let envelope: ThroneWebhookEnvelope;
  try {
    envelope = JSON.parse(input.rawBody) as ThroneWebhookEnvelope;
  } catch {
    return {
      statusCode: 400,
      body: { ok: false, status: "rejected", reason: "invalid_json" },
    };
  }

  const eventId = typeof envelope.event_id === "string" ? envelope.event_id.trim() : "";
  const eventType = typeof envelope.event_type === "string" ? envelope.event_type.trim() : "";
  if (!eventId || !eventType) {
    return {
      statusCode: 400,
      body: { ok: false, status: "rejected", reason: "missing_event_id_or_type" },
    };
  }

  // 2. Idempotency check via PRIMARY KEY (event_id)
  const insertEvent = await db
    .prepare(
      `INSERT OR IGNORE INTO throne_webhook_events
       (event_id, event_type, signature_timestamp, payload_json, processing_status, reason, received_at)
       VALUES (?, ?, ?, ?, 'ignored', 'processing', ?)`
    )
    .bind(eventId, eventType, sigCheck.timestamp, input.rawBody, nowIso)
    .run();

  if (insertEvent.meta.changes === 0) {
    return {
      statusCode: 200,
      body: { ok: true, status: "duplicate", eventId },
    };
  }

  if (!SUPPORTED_THRONE_EVENTS.has(eventType)) {
    await db
      .prepare(
        `UPDATE throne_webhook_events
         SET processing_status = 'ignored', reason = 'unsupported_event_type'
         WHERE event_id = ?`
      )
      .bind(eventId)
      .run();
    return {
      statusCode: 200,
      body: { ok: true, status: "ignored", eventId, reason: "unsupported_event_type" },
    };
  }

  await expireStaleHolds(db, nowIso);

  const data = envelope.data ?? {};
  const itemName = (data.item_name ?? data.item_title ?? "") as string;
  const amountMinor = parseAmountMinor(data.price ?? data.amount);
  const currency = typeof data.currency === "string" ? data.currency.trim().toUpperCase() : "";
  const gifterUsername =
    typeof data.gifter_username === "string" ? data.gifter_username.trim().slice(0, 80) : null;
  const messageText = typeof data.message === "string" ? data.message : null;

  // 3. Extract explicit booking code (NEVER match solely by amount!)
  const extracted = extractBookingCode(messageText);

  const sendToManualReview = async (
    reason: string,
    matchedBooking: BookingRecord | null
  ): Promise<ProcessThroneWebhookResult> => {
    let targetBookingId = matchedBooking?.id ?? null;
    let sessionTitle = "Compra Throne sin reserva asociada";
    let slotDateAr = nowIso.slice(0, 10);
    let slotTimeAr = utcToArgentinaTimeStr(new Date(nowIso));

    if (matchedBooking) {
      await db
        .prepare(
          `UPDATE bookings
           SET status = 'manual_review',
               throne_event_id = ?,
               throne_gifter_username = ?,
               matched_amount_minor = ?,
               matched_currency = ?,
               manual_review_reason = ?,
               updated_at = ?
           WHERE id = ? AND status NOT IN ('confirmed', 'completed')`
        )
        .bind(
          eventId,
          gifterUsername,
          amountMinor,
          currency || null,
          reason,
          nowIso,
          matchedBooking.id
        )
        .run();

      const st = await db
        .prepare("SELECT title FROM session_types WHERE id = ?")
        .bind(matchedBooking.session_type_id)
        .first<{ title: string }>();
      sessionTitle = st?.title ?? matchedBooking.expected_item_name;
      slotDateAr = matchedBooking.slot_date_ar;
      slotTimeAr = utcToArgentinaTimeStr(new Date(matchedBooking.slot_start_utc));
    } else {
      // Create an explicit manual_review booking row linked to first active session type if available
      const fallbackType = await db
        .prepare("SELECT id, title FROM session_types ORDER BY created_at ASC LIMIT 1")
        .first<{ id: string; title: string }>();
      if (fallbackType) {
        targetBookingId = randomId("bk_mr");
        const statusTokenHash = await sha256Hex(randomId("mr_tok"));
        await db
          .prepare(
            `INSERT INTO bookings (
               id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
               status, code_hash, code_hint, status_token_hash, hold_expires_at,
               expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
               visitor_timezone, throne_event_id, throne_gifter_username,
               matched_amount_minor, matched_currency, manual_review_reason, created_at, updated_at
             )
             VALUES (?, ?, ?, ?, ?, 'manual_review', NULL, NULL, ?, ?, ?, 'https://throne.com/goddessjuli', ?, ?, 'UTC', ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            targetBookingId,
            fallbackType.id,
            nowIso,
            nowIso,
            slotDateAr,
            statusTokenHash,
            nowIso,
            itemName || "(sin nombre de artículo)",
            amountMinor ?? 0,
            currency || "EUR",
            eventId,
            gifterUsername,
            amountMinor,
            currency || null,
            reason,
            nowIso,
            nowIso
          )
          .run();
      }
    }

    await db
      .prepare(
        `UPDATE throne_webhook_events
         SET processing_status = 'manual_review', booking_id = ?, reason = ?
         WHERE event_id = ?`
      )
      .bind(targetBookingId, reason, eventId)
      .run();

    await enqueueNotification(db, {
      channel: "telegram_admin",
      eventKey: `tg:manual_review:${eventId}`,
      nowIso,
      payload: {
        kind: "manual_review",
        bookingId: targetBookingId ?? eventId,
        sessionTitle: itemName || sessionTitle,
        slotDateAr,
        slotTimeAr,
        amountLabel: amountMinor ? formatMinorAmount(amountMinor, currency || "EUR") : "desconocido",
        reason,
      },
    });

    return {
      statusCode: 200,
      body: {
        ok: true,
        status: "manual_review",
        eventId,
        bookingId: targetBookingId ?? undefined,
        reason,
      },
    };
  };

  if (extracted.status === "missing") {
    return sendToManualReview("missing_booking_code_in_message", null);
  }
  if (extracted.status === "ambiguous") {
    return sendToManualReview("multiple_booking_codes_in_message", null);
  }

  const codeHash = await sha256Hex(extracted.code);
  const booking = await db
    .prepare("SELECT * FROM bookings WHERE code_hash = ?")
    .bind(codeHash)
    .first<BookingRecord>();

  if (!booking) {
    return sendToManualReview("booking_code_not_found", null);
  }

  if (booking.status !== "held") {
    return sendToManualReview(`booking_status_${booking.status}`, booking);
  }

  if (booking.hold_expires_at <= nowIso) {
    return sendToManualReview("booking_hold_expired", booking);
  }

  // 4. Strict verification of item, amount, and currency
  if (!itemName || normalizeText(itemName) !== normalizeText(booking.expected_item_name)) {
    return sendToManualReview("item_name_mismatch", booking);
  }

  if (amountMinor === null || amountMinor !== booking.expected_amount_minor) {
    return sendToManualReview("amount_mismatch", booking);
  }

  if (!currency || currency !== booking.expected_currency.toUpperCase()) {
    return sendToManualReview("currency_mismatch", booking);
  }

  // 5. All checks passed -> Atomically confirm booking & invalidate single-use code reuse
  const confirmRes = await db
    .prepare(
      `UPDATE bookings
       SET status = 'confirmed',
           payment_source = 'throne_webhook',
           throne_event_id = ?,
           throne_gifter_username = ?,
           matched_amount_minor = ?,
           matched_currency = ?,
           confirmed_at = ?,
           updated_at = ?
       WHERE id = ? AND status = 'held' AND hold_expires_at > ?`
    )
    .bind(
      eventId,
      gifterUsername,
      amountMinor,
      currency,
      nowIso,
      nowIso,
      booking.id,
      nowIso
    )
    .run();

  if (confirmRes.meta.changes !== 1) {
    return sendToManualReview("concurrent_status_change", booking);
  }

  await db
    .prepare(
      `UPDATE throne_webhook_events
       SET processing_status = 'confirmed', booking_id = ?, reason = 'verified_match'
       WHERE event_id = ?`
    )
    .bind(booking.id, eventId)
    .run();

  const sessionType = await db
    .prepare("SELECT title FROM session_types WHERE id = ?")
    .bind(booking.session_type_id)
    .first<Pick<SessionTypeRecord, "title">>();

  await enqueueNotification(db, {
    channel: "telegram_admin",
    eventKey: `tg:confirmed:${booking.id}`,
    nowIso,
    payload: {
      kind: "booking_confirmed",
      bookingId: booking.id,
      sessionTitle: sessionType?.title ?? booking.expected_item_name,
      slotDateAr: booking.slot_date_ar,
      slotTimeAr: utcToArgentinaTimeStr(new Date(booking.slot_start_utc)),
      amountLabel: formatMinorAmount(amountMinor, currency),
    },
  });

  return {
    statusCode: 200,
    body: {
      ok: true,
      status: "confirmed",
      eventId,
      bookingId: booking.id,
    },
  };
}
