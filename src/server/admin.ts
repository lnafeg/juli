import { randomId } from "./crypto";
import { expireStaleHolds, readHostSettings } from "./bookings";
import { isValidIanaTimeZone, parseTimeToMinutes } from "./timezone";
import type {
  BookingRecord,
  BookingStatus,
  DateExceptionRecord,
  DbLike,
  SessionTypeRecord,
  WeeklyTemplateRecord,
} from "./types";

const ALLOWED_ADMIN_TRANSITIONS: Record<string, BookingStatus> = {
  approve: "confirmed",
  reject: "cancelled",
  cancel: "cancelled",
  complete: "completed",
  no_show: "no_show",
};

export async function getAdminOverview(db: DbLike, nowIso = new Date().toISOString()) {
  await expireStaleHolds(db, nowIso);

  const [hostSettings, sessionTypes, templates, exceptions, bookings, webhookEvents, outbox] =
    await Promise.all([
      readHostSettings(db),
      db.prepare("SELECT * FROM session_types ORDER BY created_at ASC").all<SessionTypeRecord>(),
      db
        .prepare("SELECT * FROM weekly_templates ORDER BY session_type_id, day_of_week, start_time_ar")
        .all<WeeklyTemplateRecord>(),
      db.prepare("SELECT * FROM date_exceptions ORDER BY date_ar ASC").all<DateExceptionRecord>(),
      db
        .prepare("SELECT * FROM bookings ORDER BY slot_start_utc DESC LIMIT 100")
        .all<BookingRecord>(),
      db
        .prepare(
          `SELECT event_id, event_type, processing_status, booking_id, reason, received_at
           FROM throne_webhook_events
           ORDER BY received_at DESC LIMIT 50`
        )
        .all(),
      db
        .prepare(
          `SELECT id, channel, status, attempts, max_attempts, next_retry_at, last_error, created_at, sent_at
           FROM notification_outbox
           ORDER BY created_at DESC LIMIT 50`
        )
        .all(),
    ]);

  return {
    hostSettings,
    sessionTypes: sessionTypes.results,
    templates: templates.results,
    exceptions: exceptions.results,
    bookings: bookings.results.map((b) => ({
      id: b.id,
      sessionTypeId: b.session_type_id,
      slotStartUtc: b.slot_start_utc,
      slotEndUtc: b.slot_end_utc,
      slotDateAr: b.slot_date_ar,
      status: b.status,
      codeHint: b.code_hint,
      holdExpiresAt: b.hold_expires_at,
      expectedItemName: b.expected_item_name,
      expectedAmountMinor: b.expected_amount_minor,
      expectedCurrency: b.expected_currency,
      throneEventId: b.throne_event_id,
      throneGifterUsername: b.throne_gifter_username,
      matchedAmountMinor: b.matched_amount_minor,
      matchedCurrency: b.matched_currency,
      manualReviewReason: b.manual_review_reason,
      paymentSource: b.payment_source || (b.throne_event_id ? "throne_webhook" : "manual_admin"),
      confirmedAt: b.confirmed_at,
      createdAt: b.created_at,
    })),
    webhookEvents: webhookEvents.results,
    outbox: outbox.results,
  };
}

export async function updateHostSettings(
  db: DbLike,
  input: {
    hostTimezone: string;
    hostLocationLabel: string;
    travelNotice?: string;
  },
  nowIso = new Date().toISOString()
): Promise<
  | { ok: true; settings: { hostTimezone: string; hostLocationLabel: string; travelNotice: string } }
  | { ok: false; error: string }
> {
  const tz = input.hostTimezone?.trim();
  if (!isValidIanaTimeZone(tz)) {
    return { ok: false, error: "Zona horaria IANA inválida (ej. Europe/Madrid o America/Argentina/Buenos_Aires)." };
  }
  const locationLabel = (input.hostLocationLabel || "").trim().slice(0, 80);
  if (!locationLabel) {
    return { ok: false, error: "Indicá un nombre de ubicación (ej. Argentina o Madrid)." };
  }
  const travelNotice = (input.travelNotice || "").trim().slice(0, 240);

  await db
    .prepare(
      `INSERT INTO host_settings (id, host_timezone, host_location_label, travel_notice, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         host_timezone = excluded.host_timezone,
         host_location_label = excluded.host_location_label,
         travel_notice = excluded.travel_notice,
         updated_at = excluded.updated_at`
    )
    .bind(tz, locationLabel, travelNotice, nowIso)
    .run();

  return {
    ok: true,
    settings: { hostTimezone: tz, hostLocationLabel: locationLabel, travelNotice },
  };
}

export async function upsertSessionType(
  db: DbLike,
  input: {
    id?: string;
    slug: string;
    title: string;
    description: string;
    durationMinutes: number;
    bufferMinutes: number;
    minNoticeHours: number;
    defaultCapacity?: number;
    throneItemName: string;
    throneItemUrl: string;
    expectedAmountMinor: number;
    expectedCurrency: string;
    isActive?: boolean;
  },
  nowIso = new Date().toISOString()
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const title = input.title?.trim();
  const slug = input.slug?.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const itemName = input.throneItemName?.trim();
  const itemUrl = input.throneItemUrl?.trim();
  const currency = (input.expectedCurrency || "EUR").trim().toUpperCase();

  if (!title || !slug || !itemName || !itemUrl.startsWith("https://")) {
    return { ok: false, error: "Datos obligatorios faltantes o URL de Throne inválida." };
  }
  if (input.durationMinutes < 5 || input.durationMinutes > 480) {
    return { ok: false, error: "Duración debe estar entre 5 y 480 minutos." };
  }
  const capacity = Math.max(1, Math.min(50, Math.round(input.defaultCapacity ?? 1)));
  const amountMinor = Math.round(input.expectedAmountMinor);
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return { ok: false, error: "Precio esperado inválido." };
  }

  if (input.id) {
    const res = await db
      .prepare(
        `UPDATE session_types
         SET slug = ?, title = ?, description = ?,
             duration_minutes = ?, buffer_minutes = ?, min_notice_hours = ?, default_capacity = ?,
             throne_item_name = ?, throne_item_url = ?, expected_amount_minor = ?, expected_currency = ?,
             is_active = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        slug,
        title,
        (input.description || "").trim(),
        Math.round(input.durationMinutes),
        Math.max(0, Math.round(input.bufferMinutes ?? 15)),
        Math.max(0, Math.round(input.minNoticeHours ?? 2)),
        capacity,
        itemName,
        itemUrl,
        amountMinor,
        currency,
        input.isActive === false ? 0 : 1,
        nowIso,
        input.id
      )
      .run();
    if (res.meta.changes === 0) return { ok: false, error: "Tipo de sesión no encontrado." };
    return { ok: true, id: input.id };
  }

  const id = randomId("st");
  await db
    .prepare(
      `INSERT INTO session_types (
         id, slug, title, description,
         duration_minutes, buffer_minutes, min_notice_hours, default_capacity,
         throne_item_name, throne_item_url, expected_amount_minor, expected_currency,
         is_active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      slug,
      title,
      (input.description || "").trim(),
      Math.round(input.durationMinutes),
      Math.max(0, Math.round(input.bufferMinutes ?? 15)),
      Math.max(0, Math.round(input.minNoticeHours ?? 2)),
      capacity,
      itemName,
      itemUrl,
      amountMinor,
      currency,
      input.isActive === false ? 0 : 1,
      nowIso,
      nowIso
    )
    .run();

  return { ok: true, id };
}

export async function createWeeklyTemplate(
  db: DbLike,
  input: {
    sessionTypeId: string;
    dayOfWeek: number;
    startTimeAr: string;
    endTimeAr: string;
    capacityOverride?: number | null;
  },
  nowIso = new Date().toISOString()
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (input.dayOfWeek < 0 || input.dayOfWeek > 6) {
    return { ok: false, error: "Día de la semana inválido (0-6)." };
  }
  try {
    const startMin = parseTimeToMinutes(input.startTimeAr);
    const endMin = parseTimeToMinutes(input.endTimeAr);
    if (endMin <= startMin) {
      return { ok: false, error: "La hora de fin debe ser posterior a la de inicio." };
    }
  } catch {
    return { ok: false, error: "Formato horario inválido (HH:MM)." };
  }

  const cap =
    input.capacityOverride === null || input.capacityOverride === undefined
      ? null
      : Math.max(1, Math.min(50, Math.round(input.capacityOverride)));

  const id = randomId("wt");
  await db
    .prepare(
      `INSERT INTO weekly_templates
       (id, session_type_id, day_of_week, start_time_ar, end_time_ar, capacity_override, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .bind(id, input.sessionTypeId, input.dayOfWeek, input.startTimeAr, input.endTimeAr, cap, nowIso)
    .run();

  return { ok: true, id };
}

export async function updateWeeklyTemplate(
  db: DbLike,
  input: {
    id: string;
    startTimeAr?: string;
    endTimeAr?: string;
    capacityOverride?: number | null;
    isActive?: boolean;
  }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const existing = await db
    .prepare("SELECT * FROM weekly_templates WHERE id = ?")
    .bind(input.id)
    .first<WeeklyTemplateRecord>();

  if (!existing) return { ok: false, error: "Franja semanal no encontrada." };

  const startTime = input.startTimeAr ?? existing.start_time_ar;
  const endTime = input.endTimeAr ?? existing.end_time_ar;
  try {
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
      return { ok: false, error: "La hora de fin debe ser posterior a la de inicio." };
    }
  } catch {
    return { ok: false, error: "Formato horario inválido (HH:MM)." };
  }

  const cap =
    input.capacityOverride === undefined
      ? existing.capacity_override
      : input.capacityOverride === null
        ? null
        : Math.max(1, Math.min(50, Math.round(input.capacityOverride)));
  const isActive = input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0;

  await db
    .prepare(
      `UPDATE weekly_templates
       SET start_time_ar = ?, end_time_ar = ?, capacity_override = ?, is_active = ?
       WHERE id = ?`
    )
    .bind(startTime, endTime, cap, isActive, input.id)
    .run();

  return { ok: true };
}

export async function deleteWeeklyTemplate(db: DbLike, id: string): Promise<boolean> {
  const res = await db.prepare("DELETE FROM weekly_templates WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

export async function createDateException(
  db: DbLike,
  input: {
    sessionTypeId?: string | null;
    dateAr: string;
    isClosed: boolean;
    startTimeAr?: string | null;
    endTimeAr?: string | null;
    capacityOverride?: number | null;
    reason?: string | null;
    hostTimezone?: string | null;
    hostLocationLabel?: string | null;
  },
  nowIso = new Date().toISOString()
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateAr)) {
    return { ok: false, error: "Fecha inválida (YYYY-MM-DD)." };
  }
  const hostTimezone = input.hostTimezone?.trim() || null;
  if (hostTimezone && !isValidIanaTimeZone(hostTimezone)) {
    return { ok: false, error: "Zona horaria IANA inválida." };
  }
  const hostLocationLabel = input.hostLocationLabel?.trim().slice(0, 80) || null;
  if (!input.isClosed) {
    if (!input.startTimeAr || !input.endTimeAr) {
      return { ok: false, error: "Indicá horario de inicio y fin para abrir esta fecha." };
    }
    try {
      if (parseTimeToMinutes(input.endTimeAr) <= parseTimeToMinutes(input.startTimeAr)) {
        return { ok: false, error: "Horario de fin debe ser posterior al de inicio." };
      }
    } catch {
      return { ok: false, error: "Formato horario inválido (HH:MM)." };
    }
  }

  const id = randomId("ex");
  await db
    .prepare(
      `INSERT INTO date_exceptions
       (id, session_type_id, date_ar, is_closed, start_time_ar, end_time_ar, capacity_override, reason, host_timezone, host_location_label, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      input.sessionTypeId || null,
      input.dateAr,
      input.isClosed ? 1 : 0,
      input.isClosed ? null : input.startTimeAr ?? null,
      input.isClosed ? null : input.endTimeAr ?? null,
      input.capacityOverride ?? null,
      input.reason?.trim().slice(0, 200) || null,
      input.isClosed ? null : hostTimezone,
      input.isClosed ? null : hostLocationLabel,
      nowIso
    )
    .run();

  return { ok: true, id };
}

export async function deleteDateException(db: DbLike, id: string): Promise<boolean> {
  const res = await db.prepare("DELETE FROM date_exceptions WHERE id = ?").bind(id).run();
  return res.meta.changes > 0;
}

export async function updateBookingStatusByAdmin(
  db: DbLike,
  bookingId: string,
  action: string,
  nowIso = new Date().toISOString()
): Promise<{ ok: true; status: BookingStatus } | { ok: false; statusCode: 400 | 404; error: string }> {
  const nextStatus = ALLOWED_ADMIN_TRANSITIONS[action];
  if (!nextStatus) {
    return { ok: false, statusCode: 400, error: "Acción administrativa no permitida." };
  }

  const existing = await db
    .prepare("SELECT id, confirmed_at, throne_event_id FROM bookings WHERE id = ?")
    .bind(bookingId)
    .first<{ id: string; confirmed_at: string | null; throne_event_id: string | null }>();

  if (!existing) {
    return { ok: false, statusCode: 404, error: "Reserva no encontrada." };
  }

  const confirmedAt =
    nextStatus === "confirmed" ? existing.confirmed_at || nowIso : existing.confirmed_at;
  const paymentSource =
    nextStatus === "confirmed" && !existing.throne_event_id ? "manual_admin" : undefined;

  if (paymentSource) {
    await db
      .prepare(
        `UPDATE bookings
         SET status = ?, confirmed_at = ?, payment_source = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(nextStatus, confirmedAt, paymentSource, nowIso, bookingId)
      .run();
  } else {
    await db
      .prepare(
        `UPDATE bookings
         SET status = ?, confirmed_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(nextStatus, confirmedAt, nowIso, bookingId)
      .run();
  }

  return { ok: true, status: nextStatus };
}
