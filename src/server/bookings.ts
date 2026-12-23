import {
  generateBookingCode,
  generateSecureToken,
  randomId,
  sha256Hex,
  timingSafeEqual,
} from "./crypto";
import {
  formatMinorAmount,
  isPlaceholderThroneItem,
  readHostSettings,
} from "./host-settings";
import {
  addDaysToDateStr,
  buildPublicSlotDTO,
  generateDaySlots,
  getWeekStartMondayAr,
  utcToZonedDateStr,
  utcToZonedTimeStr,
} from "./timezone";
import type {
  BookingRecord,
  DateExceptionRecord,
  DbLike,
  PublicSlotDTO,
  SessionTypeRecord,
  WeeklyTemplateRecord,
} from "./types";

export { formatMinorAmount, isPlaceholderThroneItem, readHostSettings };

export const DEFAULT_HOLD_MINUTES = 15;
export const MAX_BOOKING_WEEKS_AHEAD = 8;

/**
 * Transitions expired holds to 'expired', freeing their capacity cleanly.
 */
export async function expireStaleHolds(db: DbLike, nowIso = new Date().toISOString()): Promise<number> {
  const res = await db
    .prepare(
      `UPDATE bookings
       SET status = 'expired', updated_at = ?
       WHERE status = 'held' AND hold_expires_at <= ?`
    )
    .bind(nowIso, nowIso)
    .run();
  return res.meta.changes;
}

export interface WeeklyAvailabilityResponse {
  weekStartAr: string;
  weekEndAr: string;
  minWeekStartAr: string;
  maxWeekStartAr: string;
  maxWeeksAhead: number;
  maxDaysAhead: number;
  argentinaTimezone: string;
  hostTimezone: string;
  hostLocationLabel: string;
  travelNotice: string;
  sessionTypes: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    durationMinutes: number;
    bufferMinutes: number;
    minNoticeHours: number;
    defaultCapacity: number;
    throneItemName: string;
    throneItemUrl: string;
    expectedAmountMinor: number;
    expectedCurrency: string;
  }>;
  days: Array<{
    dateAr: string;
    hostTimezone?: string;
    hostLocationLabel?: string;
    slots: PublicSlotDTO[];
  }>;
  upcomingDays: Array<{
    dateAr: string;
    hostTimezone?: string;
    hostLocationLabel?: string;
    slots: PublicSlotDTO[];
  }>;
}

export async function getWeeklyAvailability(
  db: DbLike,
  params: {
    weekStartAr?: string;
    sessionTypeId?: string;
    nowIso?: string;
  }
): Promise<WeeklyAvailabilityResponse> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowDate = new Date(nowIso);
  await expireStaleHolds(db, nowIso);

  const host = await readHostSettings(db);
  const todayHost = utcToZonedDateStr(nowDate, host.hostTimezone);
  const minWeekStartAr = getWeekStartMondayAr(todayHost);
  const maxWeekStartAr = addDaysToDateStr(minWeekStartAr, MAX_BOOKING_WEEKS_AHEAD * 7);
  let weekStartAr =
    params.weekStartAr && /^\d{4}-\d{2}-\d{2}$/.test(params.weekStartAr)
      ? params.weekStartAr
      : minWeekStartAr;
  if (weekStartAr < minWeekStartAr) weekStartAr = minWeekStartAr;
  if (weekStartAr > maxWeekStartAr) weekStartAr = maxWeekStartAr;
  const weekEndAr = addDaysToDateStr(weekStartAr, 6);

  const sessionTypesRes = await db
    .prepare("SELECT * FROM session_types WHERE is_active = 1 ORDER BY created_at ASC")
    .all<SessionTypeRecord>();

  // Safety guard: never expose placeholder Throne items in public booking calendar
  // (sessions that explicitly disable Throne tribute requirement are allowed)
  const sessionTypes = sessionTypesRes.results.filter(
    (st) => st.require_throne_tribute === 0 || !isPlaceholderThroneItem(st.throne_item_name)
  );
  const activeType =
    sessionTypes.find((st) => st.id === params.sessionTypeId || st.slug === params.sessionTypeId) ??
    sessionTypes[0];

  const maxDaysAhead = MAX_BOOKING_WEEKS_AHEAD * 7;
  const horizonEndAr = addDaysToDateStr(todayHost, maxDaysAhead);

  if (!activeType) {
    return {
      weekStartAr,
      weekEndAr,
      minWeekStartAr,
      maxWeekStartAr,
      maxWeeksAhead: MAX_BOOKING_WEEKS_AHEAD,
      maxDaysAhead,
      argentinaTimezone: host.hostTimezone,
      hostTimezone: host.hostTimezone,
      hostLocationLabel: host.hostLocationLabel,
      travelNotice: host.travelNotice,
      sessionTypes: [],
      days: Array.from({ length: 7 }, (_, i) => ({
        dateAr: addDaysToDateStr(weekStartAr, i),
        slots: [],
      })),
      upcomingDays: [],
    };
  }

  const queryRangeStart = weekStartAr < todayHost ? weekStartAr : todayHost;
  const queryRangeEnd = weekEndAr > horizonEndAr ? weekEndAr : horizonEndAr;

  const [templatesRes, exceptionsRes, occupiedRes] = await Promise.all([
    db
      .prepare("SELECT * FROM weekly_templates WHERE session_type_id = ? AND is_active = 1")
      .bind(activeType.id)
      .all<WeeklyTemplateRecord>(),
    db
      .prepare(
        `SELECT * FROM date_exceptions
         WHERE date_ar >= ? AND date_ar <= ?
           AND (session_type_id IS NULL OR session_type_id = ?)`
      )
      .bind(queryRangeStart, queryRangeEnd, activeType.id)
      .all<DateExceptionRecord>(),
    db
      .prepare(
        `SELECT slot_start_utc, COUNT(*) AS cnt
         FROM bookings
         WHERE session_type_id = ?
           AND slot_date_ar >= ?
           AND slot_date_ar <= ?
           AND (
             status IN ('confirmed', 'completed')
             OR (status = 'held' AND hold_expires_at > ?)
           )
         GROUP BY slot_start_utc`
      )
      .bind(activeType.id, queryRangeStart, queryRangeEnd, nowIso)
      .all<{ slot_start_utc: string; cnt: number }>(),
  ]);

  const occupiedMap = new Map<string, number>();
  for (const row of occupiedRes.results) {
    occupiedMap.set(row.slot_start_utc, Number(row.cnt));
  }

  const buildDayEntry = (dateAr: string) => {
    const candidates = generateDaySlots(
      activeType,
      dateAr,
      templatesRes.results,
      exceptionsRes.results,
      nowDate.getTime(),
      host.hostTimezone,
      host.hostLocationLabel,
      host.weeklyTemplatesEnabled
    );
    const slots = candidates.map((cand) =>
      buildPublicSlotDTO(activeType, cand, occupiedMap.get(cand.startUtc) ?? 0)
    );
    const dayTz = candidates[0]?.hostTimezone || host.hostTimezone;
    const dayLocation = candidates[0]?.hostLocationLabel || host.hostLocationLabel;
    return {
      dateAr,
      hostTimezone: dayTz,
      hostLocationLabel: dayLocation,
      slots,
    };
  };

  const days = Array.from({ length: 7 }, (_, idx) =>
    buildDayEntry(addDaysToDateStr(weekStartAr, idx))
  );

  const upcomingDays: WeeklyAvailabilityResponse["upcomingDays"] = [];
  for (let i = 0; i <= maxDaysAhead; i++) {
    const entry = buildDayEntry(addDaysToDateStr(todayHost, i));
    if (entry.slots.some((s) => s.status !== "cerrado")) {
      upcomingDays.push(entry);
    }
  }

  return {
    weekStartAr,
    weekEndAr,
    minWeekStartAr,
    maxWeekStartAr,
    maxWeeksAhead: MAX_BOOKING_WEEKS_AHEAD,
    maxDaysAhead,
    argentinaTimezone: host.hostTimezone,
    hostTimezone: host.hostTimezone,
    hostLocationLabel: host.hostLocationLabel,
    travelNotice: host.travelNotice,
    sessionTypes: sessionTypes.map((st) => ({
      id: st.id,
      slug: st.slug,
      title: st.title,
      description: st.description,
      durationMinutes: st.duration_minutes,
      bufferMinutes: st.buffer_minutes,
      minNoticeHours: st.min_notice_hours,
      defaultCapacity: st.default_capacity,
      throneItemName: st.throne_item_name,
      throneItemUrl: st.throne_item_url,
      expectedAmountMinor: st.expected_amount_minor,
      expectedCurrency: st.expected_currency,
    })),
    days,
    upcomingDays,
  };
}

export interface CreateHoldInput {
  sessionTypeId: string;
  slotStartUtc: string;
  visitorTimezone?: string;
  userId?: string | null;
  holdMinutes?: number;
  nowIso?: string;
}

export type CreateHoldResult =
  | {
      ok: true;
      booking: {
        id: string;
        status: "held" | "manual_review";
        skipInitialPayment?: boolean;
        bookingCode: string;
        statusToken: string;
        holdExpiresAt: string;
        sessionTitle: string;
        durationMinutes: number;
        slotStartUtc: string;
        slotEndUtc: string;
        slotDateAr: string;
        slotTimeAr: string;
        hostLocationLabel: string;
        throneItemName: string;
        throneItemUrl: string;
        expectedAmountMinor: number;
        expectedCurrency: string;
        instructions: string;
      };
    }
  | {
      ok: false;
      statusCode: 400 | 403 | 404 | 409;
      code?: "initial_required";
      error: string;
    };

export async function createBookingHold(
  db: DbLike,
  input: CreateHoldInput
): Promise<CreateHoldResult> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const holdMinutes = input.holdMinutes ?? DEFAULT_HOLD_MINUTES;

  if (!input.sessionTypeId || !input.slotStartUtc) {
    return { ok: false, statusCode: 400, error: "Faltan tipo de sesión u horario." };
  }

  const slotStartDate = new Date(input.slotStartUtc);
  if (Number.isNaN(slotStartDate.getTime())) {
    return { ok: false, statusCode: 400, error: "Formato de fecha/hora inválido." };
  }
  const normalizedStartUtc = slotStartDate.toISOString();

  const sessionType = await db
    .prepare("SELECT * FROM session_types WHERE id = ? AND is_active = 1")
    .bind(input.sessionTypeId)
    .first<SessionTypeRecord>();

  if (!sessionType) {
    return { ok: false, statusCode: 404, error: "Tipo de sesión no encontrado o inactivo." };
  }

  if (sessionType.require_throne_tribute !== 0 && isPlaceholderThroneItem(sessionType.throne_item_name)) {
    return {
      ok: false,
      statusCode: 409,
      error: "Esta sesión todavía no tiene un artículo de Throne configurado.",
    };
  }

  const host = await readHostSettings(db);
  const dateLocal = utcToZonedDateStr(slotStartDate, host.hostTimezone);
  const prevDate = addDaysToDateStr(dateLocal, -1);
  const nextDate = addDaysToDateStr(dateLocal, 1);

  const [templatesRes, exceptionsRes] = await Promise.all([
    db
      .prepare("SELECT * FROM weekly_templates WHERE session_type_id = ? AND is_active = 1")
      .bind(sessionType.id)
      .all<WeeklyTemplateRecord>(),
    db
      .prepare(
        `SELECT * FROM date_exceptions
         WHERE date_ar >= ? AND date_ar <= ?
           AND (session_type_id IS NULL OR session_type_id = ?)`
      )
      .bind(prevDate, nextDate, sessionType.id)
      .all<DateExceptionRecord>(),
  ]);

  let candidate = generateDaySlots(
    sessionType,
    dateLocal,
    templatesRes.results,
    exceptionsRes.results,
    nowMs,
    host.hostTimezone,
    host.hostLocationLabel,
    host.weeklyTemplatesEnabled
  ).find((c) => c.startUtc === normalizedStartUtc);

  if (!candidate) {
    for (const altDate of [prevDate, nextDate]) {
      const found = generateDaySlots(
        sessionType,
        altDate,
        templatesRes.results,
        exceptionsRes.results,
        nowMs,
        host.hostTimezone,
        host.hostLocationLabel,
        host.weeklyTemplatesEnabled
      ).find((c) => c.startUtc === normalizedStartUtc);
      if (found) {
        candidate = found;
        break;
      }
    }
  }

  if (!candidate || candidate.closed) {
    return {
      ok: false,
      statusCode: 409,
      error: "Esta franja está cerrada o ya no cumple la antelación mínima.",
    };
  }

  const bookingId = randomId("bk");
  const bookingCode = generateBookingCode();
  const codeHash = await sha256Hex(bookingCode);
  const codeHint = bookingCode.slice(-2);
  const statusToken = generateSecureToken(24);
  const statusTokenHash = await sha256Hex(statusToken);
  const holdExpiresAt = new Date(nowMs + holdMinutes * 60_000).toISOString();
  const visitorTz = (input.visitorTimezone || "UTC").slice(0, 64);
  const attachedUserId = input.userId?.trim() || null;

  let userHasInitialPaid = false;
  if (attachedUserId) {
    const uRow = await db
      .prepare("SELECT initial_paid_at FROM users WHERE id = ?")
      .bind(attachedUserId)
      .first<{ initial_paid_at?: string | null }>()
      .catch(() => null);
    userHasInitialPaid = Boolean(uRow?.initial_paid_at);
  }

  const isInitialSession =
    sessionType.require_throne_tribute !== 0 &&
    sessionType.throne_item_name.trim().toLowerCase() === "in1tial";
  const hasExtraTariff = sessionType.require_throne_tribute !== 0 && !isInitialSession;

  if (!userHasInitialPaid && !isInitialSession) {
    return {
      ok: false,
      statusCode: 403,
      code: "initial_required",
      error:
        "Primero tributá el In1tial (30,85 €) en Throne y mandame el comprobante por Telegram para que yo te lo marque. Después vas a poder reservar cualquier fecha abierta.",
    };
  }

  const skipInitialPayment = userHasInitialPaid && !hasExtraTariff;
  const initialStatus: "held" | "manual_review" = skipInitialPayment ? "manual_review" : "held";
  const reviewReason = skipInitialPayment
    ? "In1tial ya pagado — confirmar horario sin volver a cobrar In1tial"
    : null;

  const expireStmt = db
    .prepare(
      `UPDATE bookings
       SET status = 'expired', updated_at = ?
       WHERE status = 'held' AND hold_expires_at <= ?`
    )
    .bind(nowIso, nowIso);

  const insertStmt = db
    .prepare(
      `INSERT INTO bookings (
         id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
         status, code_hash, code_hint, status_token_hash, hold_expires_at,
         expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
         visitor_timezone, user_id, manual_review_reason, created_at, updated_at
       )
       SELECT
         ?, ?, ?, ?, ?,
         ?, ?, ?, ?, ?,
         ?, ?, ?, ?,
         ?, ?, ?, ?, ?
       WHERE (
         SELECT COUNT(*)
         FROM bookings
         WHERE session_type_id = ?
           AND slot_start_utc = ?
           AND (
             status IN ('confirmed', 'completed')
             OR (status = 'held' AND hold_expires_at > ?)
           )
       ) < ?`
    )
    .bind(
      bookingId,
      sessionType.id,
      candidate.startUtc,
      candidate.endUtc,
      candidate.dateAr,
      initialStatus,
      codeHash,
      codeHint,
      statusTokenHash,
      holdExpiresAt,
      sessionType.throne_item_name,
      sessionType.throne_item_url,
      sessionType.expected_amount_minor,
      sessionType.expected_currency.toUpperCase(),
      visitorTz,
      attachedUserId,
      reviewReason,
      nowIso,
      nowIso,
      sessionType.id,
      candidate.startUtc,
      nowIso,
      candidate.capacity
    );

  const batchResults = await db.batch([expireStmt, insertStmt]);
  const insertedChanges = batchResults[1]?.meta?.changes ?? 0;

  if (insertedChanges !== 1) {
    return {
      ok: false,
      statusCode: 409,
      error: "El último cupo de esta franja acaba de ocuparse. Elegí otro horario.",
    };
  }

  return {
    ok: true,
    booking: {
      id: bookingId,
      status: initialStatus,
      skipInitialPayment,
      bookingCode,
      statusToken,
      holdExpiresAt,
      sessionTitle: sessionType.title,
      durationMinutes: sessionType.duration_minutes,
      slotStartUtc: candidate.startUtc,
      slotEndUtc: candidate.endUtc,
      slotDateAr: candidate.dateAr,
      slotTimeAr: utcToZonedTimeStr(slotStartDate, candidate.hostTimezone || host.hostTimezone),
      hostLocationLabel: candidate.hostLocationLabel || host.hostLocationLabel,
      throneItemName: sessionType.throne_item_name,
      throneItemUrl: sessionType.throne_item_url,
      expectedAmountMinor: sessionType.expected_amount_minor,
      expectedCurrency: sessionType.expected_currency.toUpperCase(),
      instructions: skipInitialPayment
        ? "Ya pagaste el In1tial: no tenés que volver a pagarlo. Tu pedido quedó anotado para que yo confirme el horario."
        : `Comprá el artículo "${sessionType.throne_item_name}" en Throne antes de que venza el contador y pegá exactamente el código ${bookingCode} en el mensaje del regalo.`,
    },
  };
}

export async function getBookingPublicStatus(
  db: DbLike,
  params: { bookingId: string; statusToken: string | null; nowIso?: string }
): Promise<
  | {
      ok: true;
      booking: {
        id: string;
        status: string;
        holdExpiresAt: string;
        slotStartUtc: string;
        slotEndUtc: string;
        slotDateAr: string;
        expectedItemName: string;
        expectedThroneUrl: string;
        expectedAmountMinor: number;
        expectedCurrency: string;
        confirmedAt: string | null;
        canCreateAccount: boolean;
      };
    }
  | { ok: false; statusCode: 401 | 404; error: string }
> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  await expireStaleHolds(db, nowIso);

  if (!params.statusToken) {
    return { ok: false, statusCode: 401, error: "Token de consulta requerido." };
  }

  const row = await db
    .prepare("SELECT * FROM bookings WHERE id = ?")
    .bind(params.bookingId)
    .first<BookingRecord>();

  if (!row) {
    return { ok: false, statusCode: 404, error: "Reserva no encontrada." };
  }

  const providedHash = await sha256Hex(params.statusToken);
  if (!timingSafeEqual(providedHash, row.status_token_hash)) {
    return { ok: false, statusCode: 401, error: "Token de consulta inválido." };
  }

  return {
    ok: true,
    booking: {
      id: row.id,
      status: row.status,
      holdExpiresAt: row.hold_expires_at,
      slotStartUtc: row.slot_start_utc,
      slotEndUtc: row.slot_end_utc,
      slotDateAr: row.slot_date_ar,
      expectedItemName: row.expected_item_name,
      expectedThroneUrl: row.expected_throne_url,
      expectedAmountMinor: row.expected_amount_minor,
      expectedCurrency: row.expected_currency,
      confirmedAt: row.confirmed_at,
      canCreateAccount: row.status === "confirmed" || row.status === "completed",
    },
  };
}
