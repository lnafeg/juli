import { randomId } from "./crypto";
import type { AppEnv, DbLike } from "./types";

export type OutboxChannel = "telegram_admin" | "email_magic_link";

export interface TelegramAdminPayload {
  kind: "booking_confirmed" | "manual_review" | "admin_invitation_claimed";
  bookingId: string;
  sessionTitle: string;
  slotDateAr: string;
  slotTimeAr: string;
  amountLabel: string;
  reason?: string;
}

export interface MagicLinkEmailPayload {
  to: string;
  magicUrl: string;
  expiresMinutes: number;
}

export interface OutboxRow {
  id: string;
  channel: OutboxChannel;
  event_key: string;
  payload_json: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  max_attempts: number;
  next_retry_at: string;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
}

/**
 * Persists a notification in the D1 outbox table (idempotent by eventKey).
 * Delivery failures NEVER roll back booking or payment confirmation state.
 */
export async function enqueueNotification(
  db: DbLike,
  params: {
    channel: OutboxChannel;
    eventKey: string;
    payload: TelegramAdminPayload | MagicLinkEmailPayload;
    nowIso?: string;
    maxAttempts?: number;
  }
): Promise<string> {
  const id = randomId("ntf");
  const nowIso = params.nowIso ?? new Date().toISOString();
  const maxAttempts = params.maxAttempts ?? 5;

  await db
    .prepare(
      `INSERT OR IGNORE INTO notification_outbox
       (id, channel, event_key, payload_json, status, attempts, max_attempts, next_retry_at, created_at)
       VALUES (?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
    )
    .bind(
      id,
      params.channel,
      params.eventKey,
      JSON.stringify(params.payload),
      maxAttempts,
      nowIso,
      nowIso
    )
    .run();

  return id;
}

/**
 * Formats minimal admin Telegram message — strictly ZERO unnecessary personal data
 * (never includes email, IP, limits notes, or sensitive user fields).
 */
export function formatMinimalTelegramMessage(payload: TelegramAdminPayload): string {
  if (payload.kind === "admin_invitation_claimed") {
    return [
      "Invitación de administradora reclamada",
      `ID: ${payload.bookingId}`,
      `Cuenta: ${payload.sessionTitle}`,
      `Método: ${payload.amountLabel}`,
      `Fecha: ${payload.slotDateAr} ${payload.slotTimeAr}`,
    ].join("\n");
  }

  if (payload.kind === "booking_confirmed") {
    return [
      "Reserva confirmada",
      `ID: ${payload.bookingId}`,
      `Sesión: ${payload.sessionTitle}`,
      `Horario (ART): ${payload.slotDateAr} ${payload.slotTimeAr}`,
      `Importe validado: ${payload.amountLabel}`,
    ].join("\n");
  }

  return [
    "Revisión manual requerida (Throne)",
    `ID: ${payload.bookingId}`,
    `Sesión: ${payload.sessionTitle}`,
    `Horario (ART): ${payload.slotDateAr} ${payload.slotTimeAr}`,
    `Importe recibido: ${payload.amountLabel}`,
    `Motivo: ${payload.reason || "discrepancia"}`,
    "Revisá el panel /admin antes de confirmar.",
  ].join("\n");
}

async function deliverTelegram(
  payload: TelegramAdminPayload,
  env: AppEnv,
  fetchImpl: typeof fetch
): Promise<{ ok: boolean; error?: string }> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_ADMIN_CHAT_ID) {
    return { ok: false, error: "telegram_not_configured" };
  }

  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  const text = formatMinimalTelegramMessage(payload);

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_ADMIN_CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    return { ok: false, error: `telegram_http_${res.status}` };
  }
  return { ok: true };
}

async function deliverResendMagicLink(
  payload: MagicLinkEmailPayload,
  env: AppEnv,
  fetchImpl: typeof fetch
): Promise<{ ok: boolean; error?: string }> {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    return { ok: false, error: "resend_not_configured" };
  }

  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: [payload.to],
      subject: "Tu enlace de acceso privado — Goddess Juli",
      text: [
        "Tu reserva ya fue confirmada.",
        `Usá este enlace de un solo uso (vence en ${payload.expiresMinutes} minutos) para abrir tu perfil:`,
        payload.magicUrl,
        "",
        "Si no pediste este acceso, ignorá este correo.",
      ].join("\n"),
    }),
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    return { ok: false, error: `resend_http_${res.status}` };
  }
  return { ok: true };
}

export interface OutboxProcessSummary {
  processed: number;
  sent: number;
  retried: number;
  failed: number;
}

/**
 * Processes due notifications in the outbox with exponential backoff retries.
 * Never throws; safe inside ctx.waitUntil() or admin manual retry.
 */
export async function processOutbox(
  db: DbLike,
  env: AppEnv,
  fetchImpl: typeof fetch = fetch,
  nowIso = new Date().toISOString(),
  limit = 10
): Promise<OutboxProcessSummary> {
  const summary: OutboxProcessSummary = { processed: 0, sent: 0, retried: 0, failed: 0 };
  const due = await db
    .prepare(
      `SELECT * FROM notification_outbox
       WHERE status = 'pending' AND next_retry_at <= ?
       ORDER BY created_at ASC
       LIMIT ?`
    )
    .bind(nowIso, limit)
    .all<OutboxRow>();

  for (const row of due.results) {
    summary.processed += 1;
    let delivery: { ok: boolean; error?: string };

    try {
      const parsed = JSON.parse(row.payload_json);
      if (row.channel === "telegram_admin") {
        delivery = await deliverTelegram(parsed as TelegramAdminPayload, env, fetchImpl);
      } else {
        delivery = await deliverResendMagicLink(parsed as MagicLinkEmailPayload, env, fetchImpl);
      }
    } catch (err) {
      delivery = { ok: false, error: err instanceof Error ? err.message : "delivery_exception" };
    }

    const nextAttempts = row.attempts + 1;

    if (delivery.ok) {
      summary.sent += 1;
      await db
        .prepare(
          `UPDATE notification_outbox
           SET status = 'sent', attempts = ?, sent_at = ?, last_error = NULL
           WHERE id = ?`
        )
        .bind(nextAttempts, nowIso, row.id)
        .run();
    } else if (nextAttempts >= row.max_attempts) {
      summary.failed += 1;
      await db
        .prepare(
          `UPDATE notification_outbox
           SET status = 'failed', attempts = ?, last_error = ?
           WHERE id = ?`
        )
        .bind(nextAttempts, delivery.error ?? "unknown_error", row.id)
        .run();
    } else {
      summary.retried += 1;
      // Exponential backoff: 1m, 4m, 16m, 64m
      const backoffMs = Math.pow(4, nextAttempts - 1) * 60_000;
      const nextRetryAt = new Date(Date.parse(nowIso) + backoffMs).toISOString();
      await db
        .prepare(
          `UPDATE notification_outbox
           SET attempts = ?, next_retry_at = ?, last_error = ?
           WHERE id = ?`
        )
        .bind(nextAttempts, nextRetryAt, delivery.error ?? "unknown_error", row.id)
        .run();
    }
  }

  return summary;
}
