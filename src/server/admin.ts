import { randomId } from "./crypto";
import { expireStaleHolds, readHostSettings } from "./bookings";
import { computeSetupStatus } from "./setup-status";
import { isValidIanaTimeZone, parseTimeToMinutes } from "./timezone";
import type {
  AppEnv,
  BookingRecord,
  BookingStatus,
  DateExceptionRecord,
  DbLike,
  SessionTypeRecord,
  WeeklyTemplateRecord,
} from "./types";
import { isPlaceholderText, isSessionReadyToPublish, isThroneProfileOnlyUrl, slugifySessionTitle } from "../lib/admin-labels";

const ALLOWED_ADMIN_TRANSITIONS: Record<string, BookingStatus> = {
  approve: "confirmed",
  reject: "cancelled",
  cancel: "cancelled",
  complete: "completed",
  no_show: "no_show",
};

export async function getAdminOverview(
  db: DbLike,
  nowIsoOrEnv: string | Partial<AppEnv> = new Date().toISOString(),
  maybeNowIso?: string
) {
  const env: Partial<AppEnv> = typeof nowIsoOrEnv === "object" && nowIsoOrEnv !== null ? nowIsoOrEnv : {};
  const nowIso = typeof nowIsoOrEnv === "string" ? nowIsoOrEnv : maybeNowIso ?? new Date().toISOString();
  await expireStaleHolds(db, nowIso);

  const telegramConfigured = Boolean(env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_ADMIN_CHAT_ID?.trim());
  const emailConfigured = Boolean(env.RESEND_API_KEY?.trim() && env.RESEND_FROM_EMAIL?.trim());
  const notificationsConfig = {
    telegramConfigured,
    emailConfigured,
    anyConfigured: telegramConfigured || emailConfigured,
  };

  const [hostSettings, sessionTypes, templates, exceptions, bookings, webhookEvents, outbox, bookingCounts] =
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
      db
        .prepare("SELECT session_type_id, COUNT(*) AS cnt FROM bookings GROUP BY session_type_id")
        .all<{ session_type_id: string; cnt: number }>()
        .catch(() => ({ results: [] })),
    ]);

  const bookingsCountMap = new Map<string, number>();
  for (const row of bookingCounts.results) {
    bookingsCountMap.set(row.session_type_id, Number(row.cnt));
  }

  const setupStatus = await computeSetupStatus(db, env, {
    hostTimezone: hostSettings.hostTimezone,
    sessionTypes: sessionTypes.results,
    nowIso,
  });

  return {
    notificationsConfig,
    setupStatus,
    hostSettings,
    sessionTypes: sessionTypes.results.map((st) => ({
      ...st,
      bookings_count: bookingsCountMap.get(st.id) ?? 0,
    })),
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
    hostTimezone?: string;
    hostLocationLabel?: string;
    travelNotice?: string;
    weeklyTemplatesEnabled?: boolean;
  },
  nowIso = new Date().toISOString()
): Promise<
  | {
      ok: true;
      settings: {
        hostTimezone: string;
        hostLocationLabel: string;
        travelNotice: string;
        weeklyTemplatesEnabled: boolean;
      };
    }
  | { ok: false; error: string }
> {
  const existing = await readHostSettings(db);
  const tz = input.hostTimezone?.trim() || existing.hostTimezone;
  if (!isValidIanaTimeZone(tz)) {
    return { ok: false, error: "Zona horaria IANA inválida (ej. Europe/Madrid o America/Argentina/Buenos_Aires)." };
  }
  const locationLabel = (input.hostLocationLabel ?? existing.hostLocationLabel).trim().slice(0, 80);
  if (!locationLabel) {
    return { ok: false, error: "Indicá un nombre de ubicación (ej. Argentina o Madrid)." };
  }
  const travelNotice = (input.travelNotice ?? existing.travelNotice).trim().slice(0, 240);
  const weeklyTemplatesEnabled =
    typeof input.weeklyTemplatesEnabled === "boolean"
      ? input.weeklyTemplatesEnabled
      : existing.weeklyTemplatesEnabled;

  await db
    .prepare(
      `INSERT INTO host_settings (id, host_timezone, host_location_label, travel_notice, weekly_templates_enabled, updated_at)
       VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         host_timezone = excluded.host_timezone,
         host_location_label = excluded.host_location_label,
         travel_notice = excluded.travel_notice,
         weekly_templates_enabled = excluded.weekly_templates_enabled,
         updated_at = excluded.updated_at`
    )
    .bind(tz, locationLabel, travelNotice, weeklyTemplatesEnabled ? 1 : 0, nowIso)
    .run();

  return {
    ok: true,
    settings: {
      hostTimezone: tz,
      hostLocationLabel: locationLabel,
      travelNotice,
      weeklyTemplatesEnabled,
    },
  };
}

export async function upsertSessionType(
  db: DbLike,
  input: {
    id?: string;
    slug?: string;
    title: string;
    description: string;
    durationMinutes: number;
    bufferMinutes: number;
    minNoticeHours: number;
    defaultCapacity?: number;
    requireThroneTribute?: boolean;
    throneItemName?: string;
    throneItemUrl?: string;
    expectedAmountMinor?: number;
    expectedCurrency?: string;
    isActive?: boolean;
  },
  nowIso = new Date().toISOString()
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const title = input.title?.trim();
  const requireThrone = input.requireThroneTribute !== false;
  const existingRow = input.id
    ? await db
        .prepare("SELECT slug FROM session_types WHERE id = ?")
        .bind(input.id)
        .first<{ slug: string }>()
    : null;
  if (input.id && !existingRow) {
    return { ok: false, error: "Tipo de sesión no encontrado." };
  }
  const rawSlug =
    input.slug?.trim() ||
    existingRow?.slug ||
    (title ? slugifySessionTitle(title) : "");
  const slug = rawSlug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const itemName = requireThrone
    ? (input.throneItemName ?? "").trim()
    : (input.throneItemName ?? "").trim() || title || "Sin tributo Throne";
  const itemUrl = requireThrone
    ? (input.throneItemUrl ?? "").trim()
    : (input.throneItemUrl ?? "").trim() || "https://throne.com/goddessjuli";
  const currency = (input.expectedCurrency || "EUR").trim().toUpperCase();

  if (!title || !slug) {
    return { ok: false, error: "Ingresá un nombre para la sesión." };
  }
  if (requireThrone && (!itemName || !itemUrl.startsWith("https://"))) {
    return { ok: false, error: "Completá el nombre exacto y el enlace HTTPS del artículo en Throne." };
  }
  if (!requireThrone && itemUrl && !itemUrl.startsWith("https://")) {
    return { ok: false, error: "El enlace de Throne debe empezar con https://." };
  }
  if (input.isActive !== false) {
    if (isPlaceholderText(input.description)) {
      return { ok: false, error: "Completá la descripción real antes de activar la sesión." };
    }
    if (requireThrone && (isPlaceholderText(itemName) || isThroneProfileOnlyUrl(itemUrl))) {
      return {
        ok: false,
        error: "Para activar una sesión con Throne necesitás el nombre y enlace exacto del artículo (no solo el perfil).",
      };
    }
  }
  if (input.durationMinutes < 5 || input.durationMinutes > 480) {
    return { ok: false, error: "Duración debe estar entre 5 y 480 minutos." };
  }
  const capacity = Math.max(1, Math.min(50, Math.round(input.defaultCapacity ?? 1)));
  const rawAmountMinor = Math.round(Number(input.expectedAmountMinor ?? 0));
  if (requireThrone && (!Number.isFinite(rawAmountMinor) || rawAmountMinor <= 0)) {
    return { ok: false, error: "Indicá el importe del tributo mayor a 0." };
  }
  // Table CHECK requires expected_amount_minor > 0; keep a harmless internal sentinel when Throne is disabled
  const amountMinor = requireThrone ? rawAmountMinor : Math.max(100, Number.isFinite(rawAmountMinor) ? rawAmountMinor : 100);

  if (input.id) {
    const res = await db
      .prepare(
        `UPDATE session_types
         SET slug = ?, title = ?, description = ?,
             duration_minutes = ?, buffer_minutes = ?, min_notice_hours = ?, default_capacity = ?,
             require_throne_tribute = ?, throne_item_name = ?, throne_item_url = ?, expected_amount_minor = ?, expected_currency = ?,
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
        requireThrone ? 1 : 0,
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

  // Ensure slug uniqueness when auto-generated for new sessions
  let finalSlug = slug;
  const slugConflict = await db
    .prepare("SELECT id FROM session_types WHERE slug = ?")
    .bind(finalSlug)
    .first<{ id: string }>();
  if (slugConflict) {
    finalSlug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  }

  const id = randomId("st");
  await db
    .prepare(
      `INSERT INTO session_types (
         id, slug, title, description,
         duration_minutes, buffer_minutes, min_notice_hours, default_capacity,
         require_throne_tribute, throne_item_name, throne_item_url, expected_amount_minor, expected_currency,
         is_active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      finalSlug,
      title,
      (input.description || "").trim(),
      Math.round(input.durationMinutes),
      Math.max(0, Math.round(input.bufferMinutes ?? 15)),
      Math.max(0, Math.round(input.minNoticeHours ?? 2)),
      capacity,
      requireThrone ? 1 : 0,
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

export async function deleteSessionType(
  db: DbLike,
  id: string
): Promise<{ ok: true; id: string } | { ok: false; statusCode: 400 | 404 | 409; error: string }> {
  const cleanId = (id || "").trim();
  if (!cleanId) {
    return { ok: false, statusCode: 400, error: "Falta el ID de la sesión." };
  }

  const existing = await db
    .prepare("SELECT id FROM session_types WHERE id = ?")
    .bind(cleanId)
    .first<{ id: string }>();
  if (!existing) {
    return { ok: false, statusCode: 404, error: "Sesión no encontrada." };
  }

  const countRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM bookings WHERE session_type_id = ?")
    .bind(cleanId)
    .first<{ cnt: number }>();
  if (Number(countRow?.cnt ?? 0) > 0) {
    return {
      ok: false,
      statusCode: 409,
      error: "Esta sesión tiene reservas registradas. Pausala o archivala para conservar el historial.",
    };
  }

  const res = await db
    .prepare(
      `DELETE FROM session_types
       WHERE id = ?
         AND NOT EXISTS (SELECT 1 FROM bookings WHERE session_type_id = ?)`
    )
    .bind(cleanId, cleanId)
    .run();

  if (res.meta.changes === 0) {
    return {
      ok: false,
      statusCode: 409,
      error: "Esta sesión tiene reservas registradas. Pausala o archivala para conservar el historial.",
    };
  }

  return { ok: true, id: cleanId };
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
    if (input.sessionTypeId) {
      const st = await db
        .prepare("SELECT title, description, is_active, require_throne_tribute, throne_item_name, throne_item_url, expected_amount_minor FROM session_types WHERE id = ?")
        .bind(input.sessionTypeId)
        .first<{
          title: string;
          description: string;
          is_active: number;
          require_throne_tribute?: number;
          throne_item_name: string;
          throne_item_url: string;
          expected_amount_minor: number;
        }>();
      if (!st) {
        return { ok: false, error: "Tipo de sesión no encontrado." };
      }
      if (st.is_active !== 1) {
        return { ok: false, error: `No podés liberar fechas para «${st.title}» mientras esté pausada.` };
      }
      if (!isSessionReadyToPublish(st)) {
        return {
          ok: false,
          error: `Completá los datos reales y el enlace exacto del artículo de Throne en «${st.title}» antes de liberar fechas.`,
        };
      }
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
    .prepare("SELECT id, confirmed_at, throne_event_id, user_id, expected_item_name FROM bookings WHERE id = ?")
    .bind(bookingId)
    .first<{
      id: string;
      confirmed_at: string | null;
      throne_event_id: string | null;
      user_id: string | null;
      expected_item_name: string | null;
    }>();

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

  if (
    nextStatus === "confirmed" &&
    existing.user_id &&
    (existing.expected_item_name || "").trim().toLowerCase() === "in1tial"
  ) {
    await db
      .prepare(
        `UPDATE users
         SET initial_paid_at = COALESCE(initial_paid_at, ?), updated_at = ?
         WHERE id = ?`
      )
      .bind(nowIso, nowIso, existing.user_id)
      .run();
  }

  return { ok: true, status: nextStatus };
}
