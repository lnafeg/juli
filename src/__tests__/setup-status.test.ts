import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatActivityEntry } from "../lib/admin-activity";
import { ADMIN_TAB_PATHS, resolveAdminTabFromLocation } from "../lib/admin-routes";
import { getAdminOverview } from "../server/admin";
import { computeSetupStatus, runSafeAutomationTest } from "../server/setup-status";
import type { AppEnv, SessionTypeRecord } from "../server/types";
import { TestD1Database } from "./d1-test-harness";

const NOW_ISO = "2027-01-04T12:00:00.000Z";
const FAKE_HEX_KEY = "a".repeat(64);

describe("Puesta en marcha, estados de automatización y pruebas seguras", () => {
  let db: TestD1Database;

  beforeEach(() => {
    db = new TestD1Database();
  });

  afterEach(() => {
    db.close();
  });

  it("muestra modo manual y estados Sin configurar cuando no hay secretos cargados", async () => {
    const overview = await getAdminOverview(db, { DB: db, SITE_URL: "https://dev.goddess-juli.pages.dev" }, NOW_ISO);
    expect(overview.setupStatus.mode).toBe("manual");
    expect(overview.setupStatus.modeLabel).toBe("Modo manual activo");
    expect(overview.setupStatus.readiness).toHaveLength(8);
    expect(overview.setupStatus.environmentKind).toBe("preview");
    expect(overview.setupStatus.missingNotices.length).toBe(3);

    for (const auto of overview.setupStatus.automations) {
      expect(auto.status).toBe("unconfigured");
      expect(auto.statusLabel).toBe(
        auto.channel === "email" ? "No disponible sin dominio propio" : "Sin configurar"
      );
    }

    const customDomain = overview.setupStatus.readiness.find((r) => r.id === "custom_domain");
    expect(customDomain?.ready).toBe(false);
    expect(customDomain?.detail).toContain("dev.goddess-juli.pages.dev");
  });

  it("marca Configurada, falta probar sin filtrar jamás secretos en la respuesta", async () => {
    const env: AppEnv = {
      DB: db,
      SITE_URL: "https://goddessjuli.com",
      TELEGRAM_BOT_TOKEN: "secret-telegram-token-XYZ",
      TELEGRAM_ADMIN_CHAT_ID: "987654321",
      RESEND_API_KEY: "re_secret_api_key_ABC",
      RESEND_FROM_EMAIL: "no-reply@goddessjuli.com",
      THRONE_PUBLIC_KEY_HEX: FAKE_HEX_KEY,
    };

    const overview = await getAdminOverview(db, env, NOW_ISO);
    const serialized = JSON.stringify(overview.setupStatus);

    // Zero secret leakage
    expect(serialized).not.toContain("secret-telegram-token-XYZ");
    expect(serialized).not.toContain("987654321");
    expect(serialized).not.toContain("re_secret_api_key_ABC");
    expect(serialized).not.toContain("no-reply@goddessjuli.com");
    expect(serialized).not.toContain(FAKE_HEX_KEY);

    for (const auto of overview.setupStatus.automations) {
      expect(auto.status).toBe("configured_untested");
      expect(auto.statusLabel).toBe("Configurada, falta probar");
    }

    const customDomain = overview.setupStatus.readiness.find((r) => r.id === "custom_domain");
    expect(customDomain?.ready).toBe(true);
    expect(overview.setupStatus.environmentKind).toBe("production");
  });

  it("ejecuta pruebas seguras de Telegram y correo sin crear reservas falsas y actualiza a Funcionando", async () => {
    const env: AppEnv = {
      DB: db,
      SITE_URL: "https://dev.goddess-juli.pages.dev",
      TELEGRAM_BOT_TOKEN: "bot-tok",
      TELEGRAM_ADMIN_CHAT_ID: "12345",
      RESEND_API_KEY: "re_tok",
      RESEND_FROM_EMAIL: "noreply@example.com",
    };

    const unconfigured = await runSafeAutomationTest(db, { DB: db }, {
      channel: "telegram",
      adminEmail: "owner@test.dev",
      nowIso: NOW_ISO,
    });
    expect(unconfigured.ok).toBe(false);
    if (!unconfigured.ok) expect(unconfigured.statusCode).toBe(400);

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("api.telegram.org")) {
        expect(String(init?.body)).not.toContain("owner@test.dev");
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.includes("api.resend.com")) {
        const payload = JSON.parse(String(init?.body)) as { to: string[] };
        expect(payload.to).toEqual(["owner@test.dev"]);
        return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;

    const tgRes = await runSafeAutomationTest(db, env, {
      channel: "telegram",
      adminEmail: "owner@test.dev",
      fetchImpl: mockFetch,
      nowIso: NOW_ISO,
    });
    expect(tgRes.ok).toBe(true);

    const mailRes = await runSafeAutomationTest(db, env, {
      channel: "email",
      adminEmail: "owner@test.dev",
      fetchImpl: mockFetch,
      nowIso: NOW_ISO,
    });
    expect(mailRes.ok).toBe(true);

    // Zero fake bookings created
    const bookingsCount = await db
      .prepare("SELECT COUNT(*) AS cnt FROM bookings")
      .first<{ cnt: number }>();
    expect(bookingsCount?.cnt).toBe(0);

    // Both channels now report "Funcionando"
    const sessions = await db.prepare("SELECT * FROM session_types").all<SessionTypeRecord>();
    const status = await computeSetupStatus(db, env, {
      hostTimezone: "America/Argentina/Buenos_Aires",
      sessionTypes: sessions.results,
      nowIso: NOW_ISO,
    });
    expect(status.automations.find((a) => a.channel === "telegram")?.statusLabel).toBe("Funcionando");
    expect(status.automations.find((a) => a.channel === "email")?.statusLabel).toBe("Funcionando");
    expect(status.mode).toBe("partial");

    // Human audit wording
    const act = formatActivityEntry({
      id: "aud_1",
      admin_email: "owner@test.dev",
      action: "automation_test_run",
      target_type: "automation",
      target_id: "telegram",
      details_json: JSON.stringify({ channel: "telegram", ok: true }),
      created_at: NOW_ISO,
    });
    expect(act.summary).toContain("Telegram");
    expect(act.summary).not.toContain("automation_test_run");
  });

  it("maneja fallo seguro en prueba externa y marca Throne Funcionando al recibir webhook verificado", async () => {
    const env: AppEnv = {
      DB: db,
      TELEGRAM_BOT_TOKEN: "bad-tok",
      TELEGRAM_ADMIN_CHAT_ID: "12345",
      THRONE_PUBLIC_KEY_HEX: FAKE_HEX_KEY,
    };

    const failFetch = vi.fn(async () => new Response("Unauthorized", { status: 401 })) as unknown as typeof fetch;
    const failed = await runSafeAutomationTest(db, env, {
      channel: "telegram",
      adminEmail: "owner@test.dev",
      fetchImpl: failFetch,
      nowIso: NOW_ISO,
    });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.statusCode).toBe(502);

    await db
      .prepare(
        `INSERT INTO throne_webhook_events
         (event_id, event_type, signature_timestamp, payload_json, processing_status, received_at)
         VALUES ('evt_verified_1', 'gift.received', 1735992000, '{}', 'manual_review', ?)`
      )
      .bind(NOW_ISO)
      .run();

    const sessions = await db.prepare("SELECT * FROM session_types").all<SessionTypeRecord>();
    const status = await computeSetupStatus(db, env, {
      hostTimezone: "America/Argentina/Buenos_Aires",
      sessionTypes: sessions.results,
      nowIso: NOW_ISO,
    });

    const tg = status.automations.find((a) => a.channel === "telegram");
    expect(tg?.status).toBe("configured_untested");
    expect(tg?.lastErrorLabel).toContain("rechazó");
    const throne = status.automations.find((a) => a.channel === "throne");
    expect(throne?.statusLabel).toBe("Funcionando");
  });

  it("migración 0010 se aplica limpio sobre 0001..0009 y claim.ts dispara processOutbox", () => {
    const legacy = new DatabaseSync(":memory:");
    try {
      const files = fs
        .readdirSync(path.resolve(process.cwd(), "migrations"))
        .filter((f) => f.endsWith(".sql"))
        .sort();
      for (const f of files) {
        legacy.exec(fs.readFileSync(path.resolve(process.cwd(), "migrations", f), "utf8"));
      }
      const tbl = legacy
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'automation_checks'")
        .get() as { name: string } | undefined;
      expect(tbl?.name).toBe("automation_checks");
    } finally {
      legacy.close();
    }

    const claimSrc = fs.readFileSync(
      path.resolve(process.cwd(), "functions/api/admin-auth/claim.ts"),
      "utf8"
    );
    expect(claimSrc).toContain("processOutbox");
  });

  it("resuelve rutas amigables del panel, normaliza ?tab= y /admin/puesta-en-marcha/ y oculta secretos y referencias a Antonio", async () => {
    expect(ADMIN_TAB_PATHS.today).toBe("/admin/hoy/");
    expect(ADMIN_TAB_PATHS.setup).toBe("/admin/configuracion/");
    expect(ADMIN_TAB_PATHS.sessions).toBe("/admin/sesiones/");
    expect(ADMIN_TAB_PATHS.agenda).toBe("/admin/agenda/");
    expect(ADMIN_TAB_PATHS.bookings).toBe("/admin/reservas/");
    expect(ADMIN_TAB_PATHS.clients).toBe("/admin/clientes/");
    expect(ADMIN_TAB_PATHS.access).toBe("/admin/accesos/");
    expect(ADMIN_TAB_PATHS.tutorial).toBe("/admin/tutorial/");

    expect(resolveAdminTabFromLocation("/admin/", "?tab=agenda")).toEqual({
      tab: "agenda",
      shouldNormalizeUrl: true,
      canonicalPath: "/admin/agenda/",
    });
    expect(resolveAdminTabFromLocation("/admin/puesta-en-marcha/", "")).toEqual({
      tab: "setup",
      shouldNormalizeUrl: true,
      canonicalPath: "/admin/configuracion/",
    });
    expect(resolveAdminTabFromLocation("/admin/tutorial/", "")).toEqual({
      tab: "tutorial",
      shouldNormalizeUrl: false,
      canonicalPath: "/admin/tutorial/",
    });

    const overview = await getAdminOverview(db, { DB: db, SITE_URL: "https://goddess-juli.pages.dev" }, NOW_ISO);
    const emailItem = overview.setupStatus.readiness.find((r) => r.id === "email");
    expect(emailItem?.statusLabel).toBe("No disponible sin dominio propio");
    expect(overview.setupStatus.readiness.every((r) => r.group === "manual" || r.group === "public_auto")).toBe(true);
    expect(JSON.stringify(overview.setupStatus)).not.toMatch(/Antonio/i);
    expect(Object.values(overview.setupStatus.varStatus).every((v) => typeof v === "boolean")).toBe(true);
  });
});
