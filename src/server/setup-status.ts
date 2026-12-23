import { isSessionReadyToPublish } from "../lib/admin-labels";
import { recordAdminAudit } from "./manual-credits";
import type { AppEnv, DbLike, SessionTypeRecord } from "./types";

export type AutomationChannel = "telegram" | "email" | "throne";
export type AutomationStatus = "unconfigured" | "configured_untested" | "working";

export const AUTOMATION_STATUS_LABELS: Record<AutomationStatus, string> = {
  unconfigured: "Sin configurar",
  configured_untested: "Configurada, falta probar",
  working: "Funcionando",
};

export interface AutomationHealthItem {
  channel: AutomationChannel;
  label: string;
  description: string;
  configured: boolean;
  status: AutomationStatus;
  statusLabel: string;
  lastVerifiedAt: string | null;
  lastErrorLabel: string | null;
}

export interface ReadinessItem {
  id:
    | "sessions"
    | "throne_items"
    | "agenda_dates"
    | "telegram"
    | "email"
    | "custom_domain"
    | "throne_test"
    | "juli_account";
  label: string;
  ready: boolean;
  statusLabel: string;
  detail: string;
  group: "manual" | "public_auto";
  targetTab?: "agenda" | "sessions" | "access" | "tutorial" | null;
}

export interface SetupStatusDTO {
  mode: "manual" | "partial" | "automatic";
  modeLabel: string;
  readyCount: number;
  totalCount: number;
  environmentKind: "preview" | "production";
  siteHost: string;
  missingNotices: string[];
  varStatus: Record<string, boolean>;
  readiness: ReadinessItem[];
  automations: AutomationHealthItem[];
  productionBlockers: Array<{
    id: string;
    label: string;
    detail: string;
  }>;
}

function safeErrorLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.toLowerCase();
  if (c.includes("not_configured")) return "Todavía falta cargar las credenciales en Cloudflare.";
  if (c.includes("401") || c.includes("403")) {
    return "El servicio rechazó la autorización. Revisá las claves cargadas en Cloudflare.";
  }
  if (c.includes("404")) {
    return "No se encontró el destino configurado (por ejemplo, el chat de Telegram).";
  }
  if (c.includes("429")) return "Demasiados intentos seguidos. Esperá un momento y reintentá.";
  if (c.includes("timeout") || c.includes("network") || c.includes("fetch")) {
    return "No hubo respuesta a tiempo del servicio externo.";
  }
  return "La última prueba no se pudo completar. Revisá la configuración en Cloudflare.";
}

function inspectSiteHost(siteUrl: string | undefined): {
  host: string;
  isCustomDomain: boolean;
  isPreview: boolean;
} {
  const raw = (siteUrl || "https://goddess-juli.pages.dev").trim();
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    const isPagesDev = host.endsWith(".pages.dev");
    const isPreview = isLocal || host.includes(".goddess-juli.pages.dev");
    const isCustomDomain = parsed.protocol === "https:" && !isLocal && !isPagesDev;
    return { host, isCustomDomain, isPreview };
  } catch {
    return { host: "sin-definir", isCustomDomain: false, isPreview: true };
  }
}

function resolveAutomationStatus(params: {
  configured: boolean;
  verifiedAt: string | null;
}): AutomationStatus {
  if (!params.configured) return "unconfigured";
  if (params.verifiedAt) return "working";
  return "configured_untested";
}

function todayInTz(tz: string, nowIso: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(nowIso));
    const map: Record<string, string> = {};
    for (const p of parts) if (p.type !== "literal") map[p.type] = p.value;
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return nowIso.slice(0, 10);
  }
}

async function readAutomationChecks(db: DbLike): Promise<
  Map<string, { status: string; last_tested_at: string; last_error_code: string | null }>
> {
  const map = new Map<
    string,
    { status: string; last_tested_at: string; last_error_code: string | null }
  >();
  try {
    const rows = await db
      .prepare("SELECT channel, status, last_tested_at, last_error_code FROM automation_checks")
      .all<{
        channel: string;
        status: string;
        last_tested_at: string;
        last_error_code: string | null;
      }>();
    for (const r of rows.results) {
      map.set(r.channel, r);
    }
  } catch {
    // Graceful fallback if migration 0010 is not yet applied
  }
  return map;
}

export async function recordAutomationCheck(
  db: DbLike,
  params: {
    channel: AutomationChannel;
    ok: boolean;
    errorCode?: string | null;
    nowIso?: string;
  }
): Promise<void> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO automation_checks (channel, status, last_tested_at, last_error_code)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(channel) DO UPDATE SET
         status = excluded.status,
         last_tested_at = excluded.last_tested_at,
         last_error_code = excluded.last_error_code`
    )
    .bind(
      params.channel,
      params.ok ? "ok" : "failed",
      nowIso,
      params.ok ? null : (params.errorCode || "test_failed").slice(0, 80)
    )
    .run();
}

export async function computeSetupStatus(
  db: DbLike,
  env: Partial<AppEnv>,
  opts: {
    hostTimezone: string;
    sessionTypes: SessionTypeRecord[];
    openDatesCount?: number;
    nowIso?: string;
  }
): Promise<SetupStatusDTO> {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const todayStr = todayInTz(opts.hostTimezone, nowIso);

  const telegramConfigured = Boolean(
    env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_ADMIN_CHAT_ID?.trim()
  );
  const emailConfigured = Boolean(
    env.RESEND_API_KEY?.trim() && env.RESEND_FROM_EMAIL?.trim()
  );
  const throneConfigured = Boolean(
    env.THRONE_PUBLIC_KEY_HEX?.trim() &&
      /^[0-9a-f]{64}$/i.test(env.THRONE_PUBLIC_KEY_HEX.trim()) &&
      !/^0+$/.test(env.THRONE_PUBLIC_KEY_HEX.trim())
  );

  const [checks, sentOutbox, verifiedThrone, openDatesRow, adminAccountsRow] = await Promise.all([
    readAutomationChecks(db),
    db
      .prepare(
        `SELECT channel, MAX(sent_at) AS last_sent_at
         FROM notification_outbox
         WHERE status = 'sent'
         GROUP BY channel`
      )
      .all<{ channel: string; last_sent_at: string | null }>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT MAX(received_at) AS last_verified_at, COUNT(*) AS total
         FROM throne_webhook_events
         WHERE processing_status IN ('confirmed', 'manual_review', 'ignored')`
      )
      .first<{ last_verified_at: string | null; total: number }>()
      .catch(() => null),
    opts.openDatesCount !== undefined
      ? Promise.resolve({ cnt: opts.openDatesCount })
      : db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM date_exceptions WHERE is_closed = 0 AND date_ar >= ?`
          )
          .bind(todayStr)
          .first<{ cnt: number }>()
          .catch(() => ({ cnt: 0 })),
    db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM admin_accounts WHERE role = 'admin' AND revoked_at IS NULL`
      )
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 })),
  ]);

  const sentMap = new Map<string, string | null>();
  for (const row of sentOutbox.results) sentMap.set(row.channel, row.last_sent_at);

  const telegramCheck = checks.get("telegram");
  const emailCheck = checks.get("email");
  const throneCheck = checks.get("throne");

  const telegramVerifiedAt =
    (telegramCheck?.status === "ok" ? telegramCheck.last_tested_at : null) ||
    sentMap.get("telegram_admin") ||
    null;
  const emailVerifiedAt =
    (emailCheck?.status === "ok" ? emailCheck.last_tested_at : null) ||
    sentMap.get("email_magic_link") ||
    null;
  const throneVerifiedAt =
    (throneCheck?.status === "ok" ? throneCheck.last_tested_at : null) ||
    verifiedThrone?.last_verified_at ||
    null;

  const telegramStatus = resolveAutomationStatus({
    configured: telegramConfigured,
    verifiedAt: telegramVerifiedAt,
  });
  const emailStatus = resolveAutomationStatus({
    configured: emailConfigured,
    verifiedAt: emailVerifiedAt,
  });
  const throneStatus = resolveAutomationStatus({
    configured: throneConfigured,
    verifiedAt: throneVerifiedAt,
  });

  const automations: AutomationHealthItem[] = [
    {
      channel: "throne",
      label: "Webhook de Throne",
      description:
        "Confirma pagos automáticamente cuando el mensaje trae el código y coinciden artículo, importe y moneda.",
      configured: throneConfigured,
      status: throneStatus,
      statusLabel: AUTOMATION_STATUS_LABELS[throneStatus],
      lastVerifiedAt: throneVerifiedAt,
      lastErrorLabel:
        throneCheck?.status === "failed" ? safeErrorLabel(throneCheck.last_error_code) : null,
    },
    {
      channel: "telegram",
      label: "Avisos por Telegram",
      description:
        "Avisa de cada reserva confirmada, revisión manual necesaria e invitación activada.",
      configured: telegramConfigured,
      status: telegramStatus,
      statusLabel: AUTOMATION_STATUS_LABELS[telegramStatus],
      lastVerifiedAt: telegramVerifiedAt,
      lastErrorLabel:
        telegramCheck?.status === "failed" ? safeErrorLabel(telegramCheck.last_error_code) : null,
    },
    {
      channel: "email",
      label: "Correo para acceso y avisos",
      description:
        "Sin dominio propio verificado no hay envío automático de correo. La recuperación se resuelve de forma manual (Google o enlace generado desde el panel).",
      configured: emailConfigured,
      status: emailStatus,
      statusLabel: emailConfigured
        ? AUTOMATION_STATUS_LABELS[emailStatus]
        : "No disponible sin dominio propio",
      lastVerifiedAt: emailVerifiedAt,
      lastErrorLabel:
        emailCheck?.status === "failed" ? safeErrorLabel(emailCheck.last_error_code) : null,
    },
  ];

  const completedSessions = opts.sessionTypes.filter((s) => isSessionReadyToPublish(s));
  const activeReadySessions = completedSessions.filter((s) => s.is_active === 1);
  const throneRequiringSessions = opts.sessionTypes.filter((s) => s.require_throne_tribute !== 0);
  const throneItemReadyCount = throneRequiringSessions.filter((s) =>
    isSessionReadyToPublish({
      description: "ok", // check Throne fields only for this readiness row
      require_throne_tribute: 1,
      throne_item_name: s.throne_item_name,
      throne_item_url: s.throne_item_url,
      expected_amount_minor: s.expected_amount_minor,
    })
  ).length;
  const openDatesCount = openDatesRow?.cnt ?? 0;
  const adminAccountCount = adminAccountsRow?.cnt ?? 0;
  const siteInfo = inspectSiteHost(env.SITE_URL);

  const missingNotices: string[] = [];
  if (throneStatus !== "working") {
    missingNotices.push(
      "Los pagos de Throne no se confirman solos todavía: revisalos manualmente en Reservas."
    );
  }
  if (telegramStatus !== "working") {
    missingNotices.push(
      "No llegan avisos por Telegram (ni reservas confirmadas, ni revisiones manuales, ni invitaciones activadas)."
    );
  }
  if (emailStatus !== "working") {
    missingNotices.push(
      "Correo automático no disponible sin dominio propio: la recuperación de acceso se hace con Google o con enlace de reclamación manual desde el panel."
    );
  }

  const readiness: ReadinessItem[] = [
    {
      id: "sessions",
      label: "Sesiones creadas y activas",
      ready: activeReadySessions.length > 0,
      statusLabel: activeReadySessions.length > 0 ? "Listo" : "Pendiente",
      detail:
        activeReadySessions.length > 0
          ? `${activeReadySessions.length} de ${opts.sessionTypes.length} sesiones listas y activas.`
          : `Hay ${opts.sessionTypes.length} sesiones cargadas, pero ninguna completa y activa todavía.`,
      group: "manual",
      targetTab: "sessions",
    },
    {
      id: "agenda_dates",
      label: "Fechas liberadas en la agenda",
      ready: openDatesCount > 0,
      statusLabel: openDatesCount > 0 ? "Listo" : "Pendiente",
      detail:
        openDatesCount > 0
          ? openDatesCount === 1
            ? "Tenés 1 fecha próxima liberada."
            : `Tenés ${openDatesCount} fechas próximas liberadas.`
          : "No liberaste fechas próximas todavía (el horario fijo semanal está apagado por defecto).",
      group: "manual",
      targetTab: "agenda",
    },
    {
      id: "juli_account",
      label: "Cuenta principal activa",
      ready: !siteInfo.isPreview && adminAccountCount > 0,
      statusLabel:
        !siteInfo.isPreview && adminAccountCount > 0
          ? "Listo"
          : siteInfo.isPreview
            ? "Se activa en producción"
            : "Pendiente",
      detail: siteInfo.isPreview
        ? adminAccountCount > 0
          ? `Entorno de pruebas (${adminAccountCount === 1 ? "1 cuenta de prueba activa" : `${adminAccountCount} cuentas de prueba activas`}). La cuenta definitiva se activa en producción.`
          : "La cuenta definitiva se activa en producción."
        : adminAccountCount > 0
          ? "Hay al menos una cuenta administradora activa."
          : "Todavía no se activó la cuenta administradora en producción.",
      group: "manual",
      targetTab: "access",
    },
    {
      id: "throne_items",
      label: "Artículo exacto de Throne por sesión",
      ready:
        throneRequiringSessions.length > 0 &&
        throneItemReadyCount === throneRequiringSessions.length,
      statusLabel:
        throneRequiringSessions.length === 0
          ? "Sin sesiones con Throne"
          : throneItemReadyCount === throneRequiringSessions.length
            ? "Listo"
            : "Pendiente",
      detail:
        throneRequiringSessions.length === 0
          ? "Ninguna sesión requiere artículo de Throne en este momento."
          : `${throneItemReadyCount} de ${throneRequiringSessions.length} sesiones tienen nombre, enlace /item/… e importe exacto.`,
      group: "public_auto",
      targetTab: "sessions",
    },
    {
      id: "throne_test",
      label: "Compra de prueba de Throne",
      ready: throneStatus === "working",
      statusLabel: AUTOMATION_STATUS_LABELS[throneStatus],
      detail:
        throneStatus === "working"
          ? "Se recibió y verificó al menos un webhook firmado de Throne."
          : throneStatus === "configured_untested"
            ? "Clave pública cargada en Cloudflare; falta hacer la compra real de prueba con y sin código."
            : "Sin configurar: mientras tanto, confirmás los pagos y comprobantes desde Reservas.",
      group: "public_auto",
      targetTab: null,
    },
    {
      id: "telegram",
      label: "Avisos por Telegram",
      ready: telegramStatus === "working",
      statusLabel: AUTOMATION_STATUS_LABELS[telegramStatus],
      detail:
        telegramStatus === "working"
          ? "Conectado y probado para avisar de reservas, revisiones e invitaciones."
          : telegramStatus === "configured_untested"
            ? "Las claves están cargadas en Cloudflare; falta ejecutar la prueba segura abajo."
            : "Sin configurar: revisá las reservas directamente dentro de este panel.",
      group: "public_auto",
      targetTab: null,
    },
    {
      id: "email",
      label: "Correo para acceso y avisos",
      ready: emailStatus === "working",
      statusLabel: emailConfigured
        ? AUTOMATION_STATUS_LABELS[emailStatus]
        : "No disponible sin dominio propio",
      detail:
        emailStatus === "working"
          ? "Envío de correos verificado y operativo."
          : emailStatus === "configured_untested"
            ? "Las claves están cargadas en Cloudflare; falta ejecutar la prueba segura abajo."
            : "No disponible sin dominio propio verificado. Recuperación con Google o enlace desde el panel.",
      group: "public_auto",
      targetTab: null,
    },
    {
      id: "custom_domain",
      label: "Dominio definitivo",
      ready: siteInfo.isCustomDomain,
      statusLabel: siteInfo.isCustomDomain ? "Listo" : "Pendiente",
      detail: siteInfo.isCustomDomain
        ? `Publicada en ${siteInfo.host}.`
        : `Actualmente en ${siteInfo.host}. Cuando conectes tu dominio propio, podés habilitar correo verificado.`,
      group: "public_auto",
      targetTab: null,
    },
  ];

  const readyCount = readiness.filter((r) => r.ready).length;
  const workingAutos = automations.filter((a) => a.status === "working").length;
  const mode: "manual" | "partial" | "automatic" =
    workingAutos === 3 ? "automatic" : workingAutos > 0 ? "partial" : "manual";
  const modeLabel =
    mode === "automatic"
      ? "Automatización completa"
      : mode === "partial"
        ? "Modo mixto (parte manual)"
        : "Modo manual activo";

  const productionBlockers = [
    {
      id: "juli_data",
      label: "Datos reales de Juli",
      detail: "Completar sesiones reales, tarifas/duraciones si quiere fijarlas, límites y cancelaciones definitivas.",
    },
    {
      id: "domain",
      label: "Dominio definitivo",
      detail: "Lanzamiento manual en goddess-juli.pages.dev; dominio propio opcional para marca y correo verificado.",
    },
    {
      id: "prod_d1",
      label: "Base de datos D1 de producción separada",
      detail: "goddess-juli-db-prod independiente de preview, con migraciones 0001–0010 aplicadas.",
    },
    {
      id: "prod_turnstile",
      label: "Turnstile de producción",
      detail: "Widget exclusivo para goddess-juli.pages.dev (claves distintas de preview).",
    },
    {
      id: "prod_secrets",
      label: "Secretos de producción en Cloudflare Pages",
      detail: "Variables de entorno Production (ALLOW_DEV_ADMIN_BYPASS=false, sin tokens de bypass).",
    },
    {
      id: "prod_google",
      label: "Google OAuth para producción",
      detail: "Origen autorizado https://goddess-juli.pages.dev en Google Cloud.",
    },
    {
      id: "prod_email",
      label: "Remitente de correo (Resend)",
      detail: "Requiere dominio propio verificado + RESEND_API_KEY y RESEND_FROM_EMAIL.",
    },
    {
      id: "prod_telegram",
      label: "Bot de Telegram",
      detail: "Crear bot con @BotFather y cargar TELEGRAM_BOT_TOKEN + TELEGRAM_ADMIN_CHAT_ID en Cloudflare.",
    },
    {
      id: "prod_throne",
      label: "Compra de prueba de Throne",
      detail: "Cargar THRONE_PUBLIC_KEY_HEX y probar compra real con código y sin código.",
    },
  ];

  const varStatus: Record<string, boolean> = {
    THRONE_PUBLIC_KEY_HEX: throneConfigured,
    TELEGRAM_BOT_TOKEN: Boolean(env.TELEGRAM_BOT_TOKEN?.trim()),
    TELEGRAM_ADMIN_CHAT_ID: Boolean(env.TELEGRAM_ADMIN_CHAT_ID?.trim()),
    RESEND_API_KEY: Boolean(env.RESEND_API_KEY?.trim()),
    RESEND_FROM_EMAIL: Boolean(env.RESEND_FROM_EMAIL?.trim()),
    SITE_URL: Boolean(env.SITE_URL?.trim()),
    NEXT_PUBLIC_SITE_URL: Boolean(env.SITE_URL?.trim()),
    GOOGLE_OAUTH_CLIENT_ID: Boolean(env.GOOGLE_OAUTH_CLIENT_ID?.trim()),
    TURNSTILE_SECRET_KEY: Boolean(env.TURNSTILE_SECRET_KEY?.trim()),
    OWNER_ADMIN_EMAIL: Boolean(env.OWNER_ADMIN_EMAIL?.trim()),
    ALLOW_DEV_ADMIN_BYPASS: env.ALLOW_DEV_ADMIN_BYPASS?.trim().toLowerCase() === "false",
  };

  return {
    mode,
    modeLabel,
    readyCount,
    totalCount: readiness.length,
    environmentKind: siteInfo.isPreview ? "preview" : "production",
    siteHost: siteInfo.host,
    missingNotices,
    varStatus,
    readiness,
    automations,
    productionBlockers,
  };
}

export async function runSafeAutomationTest(
  db: DbLike,
  env: AppEnv,
  params: {
    channel: "telegram" | "email";
    adminEmail: string;
    fetchImpl?: typeof fetch;
    nowIso?: string;
  }
): Promise<
  | { ok: true; channel: "telegram" | "email"; testedAt: string; message: string }
  | { ok: false; statusCode: 400 | 502; error: string; errorCode: string }
> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (params.channel === "telegram") {
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (!token || !chatId) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: "telegram_not_configured",
        error: "Telegram todavía no está configurado en Cloudflare Pages.",
      };
    }

    try {
      const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: [
            "Prueba segura de conexión — Panel de Goddess Juli",
            "Estado: OK",
            "No se creó ninguna reserva real ni se enviaron datos personales.",
          ].join("\n"),
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        const errorCode = `telegram_http_${res.status}`;
        await recordAutomationCheck(db, { channel: "telegram", ok: false, errorCode, nowIso });
        await recordAdminAudit(db, {
          adminEmail: params.adminEmail,
          action: "automation_test_run",
          targetType: "automation",
          targetId: "telegram",
          details: { channel: "telegram", ok: false },
          nowIso,
        });
        return {
          ok: false,
          statusCode: 502,
          errorCode,
          error: safeErrorLabel(errorCode) || "Telegram rechazó el mensaje de prueba.",
        };
      }

      await recordAutomationCheck(db, { channel: "telegram", ok: true, nowIso });
      await recordAdminAudit(db, {
        adminEmail: params.adminEmail,
        action: "automation_test_run",
        targetType: "automation",
        targetId: "telegram",
        details: { channel: "telegram", ok: true },
        nowIso,
      });
      return {
        ok: true,
        channel: "telegram",
        testedAt: nowIso,
        message: "Mensaje de prueba enviado por Telegram. Estado actualizado a Funcionando.",
      };
    } catch {
      const errorCode = "telegram_network_error";
      await recordAutomationCheck(db, { channel: "telegram", ok: false, errorCode, nowIso });
      return {
        ok: false,
        statusCode: 502,
        errorCode,
        error: safeErrorLabel(errorCode) || "No se pudo conectar con Telegram.",
      };
    }
  }

  // Email test strictly goes to the authenticated admin's own email (no open relay!)
  const apiKey = env.RESEND_API_KEY?.trim();
  const fromEmail = env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: "resend_not_configured",
      error: "El correo (Resend) todavía no está configurado en Cloudflare Pages.",
    };
  }

  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.adminEmail],
        subject: "Prueba segura de correo — Goddess Juli",
        text: [
          "Esta es una prueba de envío desde el panel de Goddess Juli.",
          "Estado: OK.",
          "No se creó ninguna reserva real ni se modificaron datos.",
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      const errorCode = `resend_http_${res.status}`;
      await recordAutomationCheck(db, { channel: "email", ok: false, errorCode, nowIso });
      await recordAdminAudit(db, {
        adminEmail: params.adminEmail,
        action: "automation_test_run",
        targetType: "automation",
        targetId: "email",
        details: { channel: "email", ok: false },
        nowIso,
      });
      return {
        ok: false,
        statusCode: 502,
        errorCode,
        error: safeErrorLabel(errorCode) || "El servicio de correo rechazó el envío de prueba.",
      };
    }

    await recordAutomationCheck(db, { channel: "email", ok: true, nowIso });
    await recordAdminAudit(db, {
      adminEmail: params.adminEmail,
      action: "automation_test_run",
      targetType: "automation",
      targetId: "email",
      details: { channel: "email", ok: true },
      nowIso,
    });
    return {
      ok: true,
      channel: "email",
      testedAt: nowIso,
      message: "Correo de prueba enviado a tu cuenta actual. Estado actualizado a Funcionando.",
    };
  } catch {
    const errorCode = "resend_network_error";
    await recordAutomationCheck(db, { channel: "email", ok: false, errorCode, nowIso });
    return {
      ok: false,
      statusCode: 502,
      errorCode,
      error: safeErrorLabel(errorCode) || "No se pudo conectar con el servicio de correo.",
    };
  }
}
