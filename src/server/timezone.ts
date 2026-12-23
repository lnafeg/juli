import type {
  DateExceptionRecord,
  PublicSlotDTO,
  SessionTypeRecord,
  SlotAvailabilityStatus,
  WeeklyTemplateRecord,
} from "./types";

export const DEFAULT_HOST_TIMEZONE = "America/Argentina/Buenos_Aires";
export const ARGENTINA_TIMEZONE = DEFAULT_HOST_TIMEZONE;

export function isValidIanaTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== "string" || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) {
    throw new Error(`Invalid HH:MM time: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getZonedParts(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function getTimeZoneOffsetMinutes(utcDate: Date, timeZone: string): number {
  const p = getZonedParts(utcDate, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtcMs - utcDate.getTime()) / 60_000);
}

/**
 * Converts a local date (YYYY-MM-DD) + minutes since 00:00 in any IANA timezone
 * into an exact UTC Date (DST-safe via 2-pass convergence).
 */
export function localDateTimeToUtc(
  dateStr: string,
  minutesFromMidnight: number,
  timeZone = DEFAULT_HOST_TIMEZONE
): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const targetLocalAsUtc = Date.UTC(year, month, day, 0, minutesFromMidnight, 0, 0);

  let offsetMin = getTimeZoneOffsetMinutes(new Date(targetLocalAsUtc), timeZone);
  let utcMs = targetLocalAsUtc - offsetMin * 60_000;
  offsetMin = getTimeZoneOffsetMinutes(new Date(utcMs), timeZone);
  utcMs = targetLocalAsUtc - offsetMin * 60_000;
  return new Date(utcMs);
}

export function argentinaDateTimeToUtc(dateAr: string, minutesFromMidnight: number): Date {
  return localDateTimeToUtc(dateAr, minutesFromMidnight, DEFAULT_HOST_TIMEZONE);
}

export function utcToZonedDateStr(date: Date, timeZone = DEFAULT_HOST_TIMEZONE): string {
  const p = getZonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function utcToZonedTimeStr(date: Date, timeZone = DEFAULT_HOST_TIMEZONE): string {
  const p = getZonedParts(date, timeZone);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function utcToArgentinaDateStr(date: Date): string {
  return utcToZonedDateStr(date, DEFAULT_HOST_TIMEZONE);
}

export function utcToArgentinaTimeStr(date: Date): string {
  return utcToZonedTimeStr(date, DEFAULT_HOST_TIMEZONE);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate()
  ).padStart(2, "0")}`;
}

export function getDayOfWeekAr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getWeekStartMondayAr(dateStr: string): string {
  const dow = getDayOfWeekAr(dateStr);
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateStr(dateStr, offset);
}

export interface GeneratedSlotCandidate {
  dateAr: string;
  startTimeAr: string;
  endTimeAr: string;
  startUtc: string;
  endUtc: string;
  capacity: number;
  closed: boolean;
  hostTimezone?: string;
  hostLocationLabel?: string | null;
}

/**
 * Generates candidate slots for a single date in the host's active IANA timezone
 * (Argentina by default, or any destination when Juli travels).
 */
export function generateDaySlots(
  sessionType: SessionTypeRecord,
  dateLocal: string,
  templates: WeeklyTemplateRecord[],
  exceptions: DateExceptionRecord[],
  nowMs: number,
  hostTimeZone = DEFAULT_HOST_TIMEZONE,
  hostLocationLabel: string | null = null,
  weeklyTemplatesEnabled = false
): GeneratedSlotCandidate[] {
  const dow = getDayOfWeekAr(dateLocal);
  const dayExceptions = exceptions.filter(
    (ex) =>
      ex.date_ar === dateLocal &&
      (ex.session_type_id === null || ex.session_type_id === sessionType.id)
  );

  const specificClosed = dayExceptions.find(
    (ex) => ex.session_type_id === sessionType.id && ex.is_closed === 1
  );
  const globalClosed = dayExceptions.find(
    (ex) => ex.session_type_id === null && ex.is_closed === 1
  );

  const customOpenExceptions = dayExceptions.filter(
    (ex) => ex.is_closed === 0 && ex.start_time_ar && ex.end_time_ar
  );

  const windows: Array<{
    startMin: number;
    endMin: number;
    capacity: number;
    forceClosed: boolean;
    timeZone: string;
    locationLabel: string | null;
  }> = [];

  if (customOpenExceptions.length > 0 && !specificClosed) {
    for (const ex of customOpenExceptions) {
      const tz =
        ex.host_timezone && isValidIanaTimeZone(ex.host_timezone)
          ? ex.host_timezone
          : hostTimeZone;
      windows.push({
        startMin: parseTimeToMinutes(ex.start_time_ar!),
        endMin: parseTimeToMinutes(ex.end_time_ar!),
        capacity: ex.capacity_override ?? sessionType.default_capacity,
        forceClosed: false,
        timeZone: tz,
        locationLabel: ex.host_location_label || hostLocationLabel,
      });
    }
  } else if (weeklyTemplatesEnabled) {
    const matchingTemplates = templates.filter(
      (t) => t.session_type_id === sessionType.id && t.day_of_week === dow && t.is_active === 1
    );
    const closedDay = Boolean(specificClosed || globalClosed);
    for (const tpl of matchingTemplates) {
      windows.push({
        startMin: parseTimeToMinutes(tpl.start_time_ar),
        endMin: parseTimeToMinutes(tpl.end_time_ar),
        capacity: tpl.capacity_override ?? sessionType.default_capacity,
        forceClosed: closedDay,
        timeZone: hostTimeZone,
        locationLabel: hostLocationLabel,
      });
    }
  }

  const step = sessionType.duration_minutes + sessionType.buffer_minutes;
  const minStartMs = nowMs + sessionType.min_notice_hours * 3_600_000;
  const seen = new Set<string>();
  const results: GeneratedSlotCandidate[] = [];

  for (const w of windows) {
    let cursor = w.startMin;
    while (cursor + sessionType.duration_minutes <= w.endMin) {
      const startDt = localDateTimeToUtc(dateLocal, cursor, w.timeZone);
      const endDt = localDateTimeToUtc(dateLocal, cursor + sessionType.duration_minutes, w.timeZone);
      const startUtc = startDt.toISOString();

      if (!seen.has(startUtc)) {
        seen.add(startUtc);
        const pastOrTooSoon = startDt.getTime() < minStartMs;
        results.push({
          dateAr: dateLocal,
          startTimeAr: formatMinutesToHHMM(cursor),
          endTimeAr: formatMinutesToHHMM(cursor + sessionType.duration_minutes),
          startUtc,
          endUtc: endDt.toISOString(),
          capacity: Math.max(1, w.capacity),
          closed: w.forceClosed || pastOrTooSoon,
          hostTimezone: w.timeZone,
          hostLocationLabel: w.locationLabel,
        });
      }
      cursor += step;
    }
  }

  return results.sort((a, b) => a.startUtc.localeCompare(b.startUtc));
}

export function buildPublicSlotDTO(
  sessionType: SessionTypeRecord,
  candidate: GeneratedSlotCandidate,
  occupiedCount: number
): PublicSlotDTO {
  const remaining = Math.max(0, candidate.capacity - occupiedCount);
  let status: SlotAvailabilityStatus;
  if (candidate.closed) {
    status = "cerrado";
  } else if (remaining === 0) {
    status = "completo";
  } else if (candidate.capacity > 1 && remaining < candidate.capacity) {
    status = "quedan_x";
  } else {
    status = "libre";
  }

  return {
    sessionTypeId: sessionType.id,
    dateAr: candidate.dateAr,
    startTimeAr: candidate.startTimeAr,
    endTimeAr: candidate.endTimeAr,
    startUtc: candidate.startUtc,
    endUtc: candidate.endUtc,
    durationMinutes: sessionType.duration_minutes,
    capacity: candidate.capacity,
    remaining: candidate.closed ? 0 : remaining,
    status,
    hostTimezone: candidate.hostTimezone,
    hostLocationLabel: candidate.hostLocationLabel,
  };
}
