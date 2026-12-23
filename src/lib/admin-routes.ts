export type AdminTabId =
  | "today"
  | "agenda"
  | "bookings"
  | "clients"
  | "sessions"
  | "setup"
  | "access"
  | "tutorial";

export const ADMIN_TAB_PATHS: Record<AdminTabId, string> = {
  today: "/admin/hoy/",
  setup: "/admin/configuracion/",
  sessions: "/admin/sesiones/",
  agenda: "/admin/agenda/",
  bookings: "/admin/reservas/",
  clients: "/admin/clientes/",
  access: "/admin/accesos/",
  tutorial: "/admin/tutorial/",
};

export const ADMIN_TAB_TITLES: Record<AdminTabId, string> = {
  today: "Hoy",
  setup: "Configuración",
  sessions: "Sesiones y tributo",
  agenda: "Agenda",
  bookings: "Reservas",
  clients: "Clientes",
  access: "Accesos",
  tutorial: "Tutorial",
};

const LEGACY_TAB_MAP: Record<string, AdminTabId> = {
  today: "today",
  hoy: "today",
  setup: "setup",
  configuracion: "setup",
  "puesta-en-marcha": "setup",
  sessions: "sessions",
  sesiones: "sessions",
  agenda: "agenda",
  bookings: "bookings",
  reservas: "bookings",
  clients: "clients",
  clientes: "clients",
  access: "access",
  accesos: "access",
  tutorial: "tutorial",
};

export function resolveAdminTabFromLocation(
  pathname: string,
  search: string,
  fallback: AdminTabId = "today"
): { tab: AdminTabId; shouldNormalizeUrl: boolean; canonicalPath: string } {
  const params = new URLSearchParams(search || "");
  const rawTabParam = params.get("tab")?.trim().toLowerCase() || "";
  if (rawTabParam && LEGACY_TAB_MAP[rawTabParam]) {
    const mapped = LEGACY_TAB_MAP[rawTabParam];
    return {
      tab: mapped,
      shouldNormalizeUrl: true,
      canonicalPath: ADMIN_TAB_PATHS[mapped],
    };
  }

  const cleanPath = (pathname || "/admin/").replace(/\/+$/, "").toLowerCase();
  if (cleanPath === "/admin/puesta-en-marcha") {
    return {
      tab: "setup",
      shouldNormalizeUrl: true,
      canonicalPath: ADMIN_TAB_PATHS.setup,
    };
  }
  for (const [id, routePath] of Object.entries(ADMIN_TAB_PATHS) as Array<[AdminTabId, string]>) {
    if (cleanPath === routePath.replace(/\/+$/, "")) {
      return {
        tab: id,
        shouldNormalizeUrl: false,
        canonicalPath: routePath,
      };
    }
  }

  return {
    tab: fallback,
    shouldNormalizeUrl: false,
    canonicalPath: ADMIN_TAB_PATHS[fallback],
  };
}
