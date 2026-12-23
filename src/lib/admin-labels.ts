export const BOOKING_STATUS_LABELS: Record<string, string> = {
  held: "Apartada (esperando pago)",
  confirmed: "Confirmada",
  manual_review: "Para revisar",
  completed: "Completada",
  cancelled: "Cancelada",
  expired: "Vencida",
  no_show: "No se presentó",
};

export const ADMIN_ROLE_LABELS: Record<string, string> = {
  owner: "Cuenta propietaria: control total del panel, sesiones, Throne y permisos del equipo.",
  admin: "Administradora: gestiona agenda, reservas, clientes y sesiones. No puede invitar ni revocar cuentas.",
};

export function isPlaceholderText(value: string | null | undefined): boolean {
  if (!value) return true;
  const v = value.trim();
  if (!v) return true;
  return v.includes("[COMPLETAR POR JULI:") || v.toLowerCase().includes("placeholder");
}

/**
 * Returns true only when URL points to a concrete Throne item (e.g. /item/...),
 * not a bare profile link like https://throne.com/goddessjuli.
 */
export function isThroneProfileOnlyUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const clean = url.trim();
  if (!clean.startsWith("https://")) return true;
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split("/").filter(Boolean);
    if ((host === "throne.com" || host === "www.throne.com") && parts.length <= 1) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function getSessionMissingRequirements(st: {
  description?: string | null;
  require_throne_tribute?: number;
  throne_item_name?: string | null;
  throne_item_url?: string | null;
  expected_amount_minor?: number | null;
}): string[] {
  const missing: string[] = [];
  if (isPlaceholderText(st.description)) missing.push("descripción real");
  if (st.require_throne_tribute !== 0) {
    if (isPlaceholderText(st.throne_item_name)) {
      missing.push("nombre exacto del artículo en Throne");
    }
    if (isThroneProfileOnlyUrl(st.throne_item_url)) {
      missing.push("enlace exacto del artículo (/item/…)");
    }
    if (
      st.expected_amount_minor !== undefined &&
      !(Number.isFinite(st.expected_amount_minor) && Number(st.expected_amount_minor) > 0)
    ) {
      missing.push("importe exacto del tributo");
    }
  }
  return missing;
}

export function isSessionReadyToPublish(st: {
  description?: string | null;
  require_throne_tribute?: number;
  throne_item_name?: string | null;
  throne_item_url?: string | null;
  expected_amount_minor?: number | null;
}): boolean {
  return getSessionMissingRequirements(st).length === 0;
}

export function getSessionPreviewTributeText(params: {
  requireThroneTribute: boolean;
  amountMinor: number;
  currency: string;
}): string {
  if (!params.requireThroneTribute) {
    return "Coordinación sin tributo automático";
  }
  if (!Number.isFinite(params.amountMinor) || params.amountMinor <= 0) {
    return "Falta indicar el importe del tributo";
  }
  return `Tributo: ${formatMoney(params.amountMinor, params.currency)}`;
}

const WEEK_DAY_SORT_ORDER = new Map<number, number>([
  [1, 0], // Lunes
  [2, 1], // Martes
  [3, 2], // Miércoles
  [4, 3], // Jueves
  [5, 4], // Viernes
  [6, 5], // Sábado
  [0, 6], // Domingo
]);

export function sortWeeklyTemplatesChronologically<
  T extends { day_of_week: number; start_time_ar: string; end_time_ar: string },
>(templates: T[]): T[] {
  return [...templates].sort((a, b) => {
    const dayDiff =
      (WEEK_DAY_SORT_ORDER.get(a.day_of_week) ?? 99) -
      (WEEK_DAY_SORT_ORDER.get(b.day_of_week) ?? 99);
    if (dayDiff !== 0) return dayDiff;
    return (
      a.start_time_ar.localeCompare(b.start_time_ar) ||
      a.end_time_ar.localeCompare(b.end_time_ar)
    );
  });
}

export function slugifySessionTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "sesion";
}

export function formatMoney(amountMinor: number, currency: string): string {
  const cur = (currency || "EUR").toUpperCase();
  const formatted = (amountMinor / 100).toFixed(2).replace(".", ",");
  return cur === "EUR" ? `${formatted} €` : `${formatted} ${cur}`;
}

export function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return capitalizeFirst(
    new Intl.DateTimeFormat("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt)
  );
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return capitalizeFirst(
    new Intl.DateTimeFormat("es-AR", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(dt)
  );
}

export function formatTimeInZone(utcIso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: tz,
    }).format(new Date(utcIso));
  } catch {
    return utcIso.slice(11, 16);
  }
}

export function formatDateTimeInZone(utcIso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: tz,
    }).format(new Date(utcIso));
  } catch {
    return utcIso.slice(0, 16).replace("T", " ");
  }
}

export function formatOutboxChannel(channel: string): string {
  if (channel === "telegram_admin") return "Aviso por Telegram para Juli";
  if (channel === "email_magic_link") return "Correo de acceso para cliente";
  return "Aviso automático";
}

export function formatOutboxError(lastError: string | null): string {
  if (!lastError) return "Pendiente de envío.";
  const lower = lastError.toLowerCase();
  if (lower.includes("missing") || lower.includes("not configured") || lower.includes("token")) {
    return "Faltan credenciales del servicio de envío.";
  }
  if (lower.includes("timeout") || lower.includes("network") || lower.includes("fetch")) {
    return "No se pudo conectar con el servicio de envío.";
  }
  if (lower.includes("401") || lower.includes("403")) {
    return "El servicio rechazó las credenciales configuradas.";
  }
  if (lower.includes("429")) {
    return "Límite temporal de envíos alcanzado.";
  }
  return "No se pudo entregar el aviso. Reintentá más tarde.";
}

export function todayStrInTz(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
