import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatActivityEntry } from "../lib/admin-activity";
import {
  getSessionMissingRequirements,
  getSessionPreviewTributeText,
  isSessionReadyToPublish,
  sortWeeklyTemplatesChronologically,
} from "../lib/admin-labels";
import { createDateException, deleteSessionType, getAdminOverview, updateBookingStatusByAdmin, updateHostSettings, upsertSessionType } from "../server/admin";
import { claimAdminInvitation, createAdminInvitation, revokeAdminTarget, type GoogleVerifier } from "../server/admin-auth";
import { claimOwnerBootstrap } from "../server/admin-bootstrap";
import { createBookingHold, getWeeklyAvailability } from "../server/bookings";
import { createManualClientWithPayment, listManualClientsAndAudit, mergeClientAccounts, setClientInitialPaid } from "../server/clients";
import { consumeMagicLink, findExistingUserByVerifiedEmail, getUserProfile, requestPreBookingMagicLink } from "../server/account";
import { completePasskeyRegistration, startPreBookingPasskeyRegistration } from "../server/passkey";
import type { AppEnv } from "../server/types";
import { TestD1Database } from "./d1-test-harness";

const BASE_NOW_ISO = "2027-01-04T12:00:00.000Z";
const TARGET_WEEK_START = "2027-01-04";

describe("Correcciones UX y guardias de seguridad de /admin/", () => {
  let db: TestD1Database;

  beforeEach(() => {
    db = new TestD1Database();
  });

  afterEach(() => {
    db.close();
  });

  it("apaga por defecto los horarios fijos semanales semilla y solo los publica si Juli los enciende", async () => {
    await db
      .prepare(
        "UPDATE session_types SET throne_item_name = 'In1tial', expected_amount_minor = 3085, is_active = 1 WHERE id = 'st_videocall_intro'"
      )
      .run();

    const offAvail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: "st_videocall_intro",
      nowIso: BASE_NOW_ISO,
    });
    expect(offAvail.days.every((d) => d.slots.length === 0)).toBe(true);

    const toggledOn = await updateHostSettings(db, { weeklyTemplatesEnabled: true }, BASE_NOW_ISO);
    expect(toggledOn.ok).toBe(true);
    if (toggledOn.ok) expect(toggledOn.settings.weeklyTemplatesEnabled).toBe(true);

    const onAvail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: "st_videocall_intro",
      nowIso: BASE_NOW_ISO,
    });
    expect(onAvail.days.some((d) => d.slots.length > 0)).toBe(true);
  });

  it("permite crear sesiones sin slug manual ni tributo por Throne y alternar activa/pausada", async () => {
    const created = await upsertSessionType(db, {
      title: "Charla de bienvenida",
      description: "Sesión introductoria breve por Telegram.",
      durationMinutes: 20,
      bufferMinutes: 10,
      minNoticeHours: 2,
      defaultCapacity: 1,
      requireThroneTribute: false,
      isActive: true,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const avail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      nowIso: BASE_NOW_ISO,
    });
    expect(avail.sessionTypes.some((s) => s.id === created.id)).toBe(true);

    const paused = await upsertSessionType(db, {
      id: created.id,
      title: "Charla de bienvenida",
      description: "Sesión introductoria breve por Telegram.",
      durationMinutes: 20,
      bufferMinutes: 10,
      minNoticeHours: 2,
      defaultCapacity: 1,
      requireThroneTribute: false,
      isActive: false,
    });
    expect(paused.ok).toBe(true);

    const row = await db
      .prepare("SELECT is_active, slug, require_throne_tribute FROM session_types WHERE id = ?")
      .bind(created.id)
      .first<{ is_active: number; slug: string; require_throne_tribute: number }>();
    expect(row?.is_active).toBe(0);
    expect(row?.slug).toContain("charla-de-bienvenida");
    expect(row?.require_throne_tribute).toBe(0);
  });

  it("impide revocar la cuenta propietaria o la propia cuenta desde /admin/", async () => {
    const env: AppEnv = {
      DB: db,
      SITE_URL: "https://goddess-juli.pages.dev",
      OWNER_BOOTSTRAP_SECRET: "BOOT-1111-2222-3333-4444-5555",
    };

    const googleMock: GoogleVerifier = async (idToken) => ({
      ok: true,
      identity:
        idToken === "owner-tok"
          ? { sub: "sub-owner", email: "owner@test.dev", emailVerified: true, name: "Owner" }
          : { sub: "sub-admin", email: "juli@test.dev", emailVerified: true, name: "Juli" },
    });

    const owner = await claimOwnerBootstrap(db, env, {
      secret: "BOOT-1111-2222-3333-4444-5555",
      mode: "google",
      idToken: "owner-tok",
      nowIso: BASE_NOW_ISO,
      googleVerifier: googleMock,
    });
    expect(owner.ok).toBe(true);
    if (!owner.ok) return;

    const inv = await createAdminInvitation(db, env, {
      createdByEmail: "owner@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    const token = new URL(inv.inviteUrl).searchParams.get("token") || "";
    const admin = await claimAdminInvitation(db, env, {
      token,
      mode: "google",
      idToken: "admin-tok",
      nowIso: BASE_NOW_ISO,
      googleVerifier: googleMock,
    });
    expect(admin.ok).toBe(true);
    if (!admin.ok) return;

    const revokeOwner = await revokeAdminTarget(db, {
      targetType: "account",
      targetId: owner.adminId,
      adminEmail: "owner@test.dev",
    });
    expect(revokeOwner.ok).toBe(false);
    if (!revokeOwner.ok) expect(revokeOwner.statusCode).toBe(403);

    const revokeSelf = await revokeAdminTarget(db, {
      targetType: "account",
      targetId: admin.adminId,
      adminEmail: "juli@test.dev",
    });
    expect(revokeSelf.ok).toBe(false);
    if (!revokeSelf.ok) expect(revokeSelf.statusCode).toBe(403);

    const revokeOther = await revokeAdminTarget(db, {
      targetType: "account",
      targetId: admin.adminId,
      adminEmail: "owner@test.dev",
    });
    expect(revokeOther.ok).toBe(true);
  });

  it("reporta honestamente si Telegram/correo están configurados, guarda origen del pago y formatea actividad humana", async () => {
    const emptyOverview = await getAdminOverview(db, { DB: db }, BASE_NOW_ISO);
    expect(emptyOverview.notificationsConfig).toEqual({
      telegramConfigured: false,
      emailConfigured: false,
      anyConfigured: false,
    });

    const configuredOverview = await getAdminOverview(
      db,
      { DB: db, TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_ADMIN_CHAT_ID: "123" },
      BASE_NOW_ISO
    );
    expect(configuredOverview.notificationsConfig.telegramConfigured).toBe(true);
    expect(configuredOverview.notificationsConfig.anyConfigured).toBe(true);

    const created = await createManualClientWithPayment(
      db,
      { DB: db, SITE_URL: "https://goddess-juli.pages.dev" },
      {
        alias: "Lucas",
        paidAt: "2027-01-04",
        amountMinor: 3085,
        currency: "EUR",
        paymentOrigin: "Bizum",
        mode: "credit",
        adminEmail: "juli.real@example.com",
        nowIso: BASE_NOW_ISO,
      }
    );
    expect(created.ok).toBe(true);

    const list = await listManualClientsAndAudit(db);
    const payRow = list.manualPayments[0] as { payment_origin?: string };
    expect(payRow.payment_origin).toBe("Bizum");

    const sampleActivity = formatActivityEntry({
      id: "aud_999999",
      admin_email: "juli.real@example.com",
      action: "manual_credit_created",
      target_type: "user",
      target_id: "usr_secret_123",
      details_json: JSON.stringify({ amountMinor: 3085, currency: "EUR", paymentOrigin: "Bizum", mode: "credit" }),
      created_at: BASE_NOW_ISO,
    });
    expect(sampleActivity.summary).toContain("30,85 €");
    expect(sampleActivity.summary).toContain("Bizum");
    expect(sampleActivity.summary).not.toContain("manual_credit_created");
    expect(sampleActivity.summary).not.toContain("usr_secret_123");
    expect(sampleActivity.actor).not.toContain("@");

    // Verify UI keeps retry button gated behind notificationsConfigured
    const dashboardSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminDashboard.tsx"),
      "utf8"
    );
    expect(dashboardSrc).toContain("Avisos automáticos no configurados: revisá las reservas en este panel.");
    expect(dashboardSrc).toContain("!notificationsConfigured");
  });

  it("bloquea liberar fechas en backend cuando la sesión está pausada o conserva texto de plantilla", async () => {
    // st_videocall_intro starts with placeholder description/item
    const blockedPlaceholder = await createDateException(db, {
      sessionTypeId: "st_videocall_intro",
      dateAr: "2027-01-10",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "21:00",
    });
    expect(blockedPlaceholder.ok).toBe(false);

    // Real data but paused session -> still blocked
    await db
      .prepare(
        `UPDATE session_types
         SET description = 'Videollamada privada de 30 minutos.',
             throne_item_name = 'In1tial',
             throne_item_url = 'https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6',
             is_active = 0
         WHERE id = 'st_videocall_intro'`
      )
      .run();
    const blockedPaused = await createDateException(db, {
      sessionTypeId: "st_videocall_intro",
      dateAr: "2027-01-10",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "21:00",
    });
    expect(blockedPaused.ok).toBe(false);

    // Blocking a date is always allowed
    const allowClose = await createDateException(db, {
      sessionTypeId: null,
      dateAr: "2027-01-10",
      isClosed: true,
      reason: "Día libre",
    });
    expect(allowClose.ok).toBe(true);

    // Active + complete session -> allowed
    await db
      .prepare("UPDATE session_types SET is_active = 1 WHERE id = 'st_videocall_intro'")
      .run();
    const allowedOpen = await createDateException(db, {
      sessionTypeId: "st_videocall_intro",
      dateAr: "2027-01-11",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "21:00",
    });
    expect(allowedOpen.ok).toBe(true);
  });

  it("migración 0009 deja weekly_templates_enabled=0 sobre una fila host_settings preexistente", () => {
    const legacyDb = new DatabaseSync(":memory:");
    try {
      const priorMigrations = [
        "0001_init.sql",
        "0002_seed_defaults.sql",
        "0003_host_settings_and_guards.sql",
        "0004_manual_clients_and_auth.sql",
        "0005_payment_source_and_credit_guard.sql",
        "0006_admin_invitations_and_auth.sql",
        "0007_owner_bootstrap_guard.sql",
        "0008_open_date_zones.sql",
      ];
      for (const file of priorMigrations) {
        legacyDb.exec(fs.readFileSync(path.resolve(process.cwd(), "migrations", file), "utf8"));
      }

      // Simulate existing remote D1 state before 0009
      legacyDb
        .prepare(
          `UPDATE host_settings
           SET host_timezone = 'Europe/Madrid',
               host_location_label = 'Madrid',
               travel_notice = 'De viaje',
               updated_at = '2026-12-21T10:00:00.000Z'
           WHERE id = 1`
        )
        .run();
      const before = legacyDb.prepare("SELECT * FROM host_settings WHERE id = 1").get() as Record<string, unknown>;
      expect(before.id).toBe(1);
      expect("weekly_templates_enabled" in before).toBe(false);

      legacyDb
        .prepare(
          `INSERT INTO users (id, alias, email, timezone, limits_notes, created_at, updated_at)
           VALUES ('usr_legacy', 'Cliente previo', NULL, 'Europe/Madrid', '', '2026-12-21T10:00:00.000Z', '2026-12-21T10:00:00.000Z')`
        )
        .run();
      legacyDb
        .prepare(
          `INSERT INTO manual_payments (id, user_id, booking_id, paid_at, amount_minor, currency, is_credit, note, created_by_admin, created_at)
           VALUES ('mp_legacy', 'usr_legacy', NULL, '2026-12-21', 3085, 'EUR', 1, 'Pago previo', 'owner@test.dev', '2026-12-21T10:00:00.000Z')`
        )
        .run();

      // Apply 0009 on top of existing data
      const m9 = fs.readFileSync(
        path.resolve(process.cwd(), "migrations/0009_admin_ux_and_guards.sql"),
        "utf8"
      );
      legacyDb.exec(m9);

      const afterSettings = legacyDb
        .prepare("SELECT id, host_timezone, host_location_label, travel_notice, weekly_templates_enabled FROM host_settings WHERE id = 1")
        .get() as Record<string, unknown>;
      expect(afterSettings).toEqual({
        id: 1,
        host_timezone: "Europe/Madrid",
        host_location_label: "Madrid",
        travel_notice: "De viaje",
        weekly_templates_enabled: 0,
      });

      const afterSession = legacyDb
        .prepare("SELECT require_throne_tribute FROM session_types WHERE id = 'st_videocall_intro'")
        .get() as { require_throne_tribute: number };
      expect(afterSession.require_throne_tribute).toBe(1);

      const afterPayment = legacyDb
        .prepare("SELECT payment_origin FROM manual_payments WHERE id = 'mp_legacy'")
        .get() as { payment_origin: string };
      expect(afterPayment.payment_origin).toBe("");
    } finally {
      legacyDb.close();
    }
  });

  it("preserva slug al renombrar una sesión, rechaza activar enlace de solo perfil y respeta la zona elegida en cita cerrada", async () => {
    // 1. Bare Throne profile URL cannot be activated
    const bareProfile = await upsertSessionType(db, {
      title: "Videollamada real",
      description: "Sesión individual de 30 minutos por Telegram.",
      durationMinutes: 30,
      bufferMinutes: 15,
      minNoticeHours: 2,
      defaultCapacity: 1,
      requireThroneTribute: true,
      throneItemName: "In1tial",
      throneItemUrl: "https://throne.com/goddessjuli",
      expectedAmountMinor: 3085,
      expectedCurrency: "EUR",
      isActive: true,
    });
    expect(bareProfile.ok).toBe(false);

    // 2. Rename existing session without passing slug -> preserves original slug
    const renamed = await upsertSessionType(db, {
      id: "st_videocall_intro",
      title: "Videollamada Exclusiva Renombrada",
      description: "Sesión individual de 30 minutos por Telegram.",
      durationMinutes: 30,
      bufferMinutes: 15,
      minNoticeHours: 2,
      defaultCapacity: 1,
      requireThroneTribute: true,
      throneItemName: "In1tial",
      throneItemUrl: "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
      expectedAmountMinor: 3085,
      expectedCurrency: "EUR",
      isActive: true,
    });
    expect(renamed.ok).toBe(true);
    const updatedRow = await db
      .prepare("SELECT slug, title FROM session_types WHERE id = 'st_videocall_intro'")
      .first<{ slug: string; title: string }>();
    expect(updatedRow?.slug).toBe("videollamada-1a1");
    expect(updatedRow?.title).toBe("Videollamada Exclusiva Renombrada");

    // 3. Manual appointment respects chosen Europe/Madrid timezone (18:00 CET = 17:00 UTC in January)
    const manual = await createManualClientWithPayment(
      db,
      { DB: db, SITE_URL: "https://dev.goddess-juli.pages.dev" },
      {
        alias: "CitaMadrid",
        paidAt: "2027-01-04",
        amountMinor: 3085,
        currency: "EUR",
        paymentOrigin: "Transferencia",
        mode: "appointment",
        appointment: {
          sessionTypeId: "st_videocall_intro",
          dateLocal: "2027-01-10",
          startTimeLocal: "18:00",
          timezone: "Europe/Madrid",
        },
        adminEmail: "owner@test.dev",
        nowIso: BASE_NOW_ISO,
      }
    );
    expect(manual.ok).toBe(true);
    if (!manual.ok || !manual.bookingId) return;
    const bookingRow = await db
      .prepare("SELECT slot_start_utc FROM bookings WHERE id = ?")
      .bind(manual.bookingId)
      .first<{ slot_start_utc: string }>();
    expect(bookingRow?.slot_start_utc).toBe("2027-01-10T17:00:00.000Z");
  });

  it("exige importe en vista previa y checklist de activación, ordena franjas y deja un solo skip-link", () => {
    // P1: Preview text when Throne tribute is required vs optional
    expect(
      getSessionPreviewTributeText({
        requireThroneTribute: true,
        amountMinor: 0,
        currency: "EUR",
      })
    ).toBe("Falta indicar el importe del tributo");
    expect(
      getSessionPreviewTributeText({
        requireThroneTribute: true,
        amountMinor: 3085,
        currency: "EUR",
      })
    ).toBe("Tributo: 30,85 €");
    expect(
      getSessionPreviewTributeText({
        requireThroneTribute: false,
        amountMinor: 0,
        currency: "EUR",
      })
    ).toBe("Coordinación sin tributo automático");

    // P1: Checklist and readiness include missing amount when Throne is required
    const missing = getSessionMissingRequirements({
      description: "Sesión real de 30 min.",
      require_throne_tribute: 1,
      throne_item_name: "In1tial",
      throne_item_url: "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
      expected_amount_minor: 0,
    });
    expect(missing).toContain("importe exacto del tributo");
    expect(
      isSessionReadyToPublish({
        description: "Sesión real de 30 min.",
        require_throne_tribute: 1,
        throne_item_name: "In1tial",
        throne_item_url: "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
        expected_amount_minor: 0,
      })
    ).toBe(false);

    // P2: Chronological sorting Mon -> Sun, then start_time_ar
    const sorted = sortWeeklyTemplatesChronologically([
      { id: "sun", day_of_week: 0, start_time_ar: "10:00", end_time_ar: "12:00" },
      { id: "mon_pm", day_of_week: 1, start_time_ar: "18:00", end_time_ar: "21:00" },
      { id: "sat", day_of_week: 6, start_time_ar: "16:00", end_time_ar: "19:00" },
      { id: "mon_am", day_of_week: 1, start_time_ar: "09:00", end_time_ar: "11:00" },
    ]);
    expect(sorted.map((s) => s.id)).toEqual(["mon_am", "mon_pm", "sat", "sun"]);

    // P2: Single skip-link (only in RootLayout, not duplicated in AdminDashboard)
    const dashboardSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminDashboard.tsx"),
      "utf8"
    );
    const layoutSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/layout.tsx"),
      "utf8"
    );
    const weeklySrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminWeeklyFallback.tsx"),
      "utf8"
    );
    const accessSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminAccessPanel.tsx"),
      "utf8"
    );
    expect(layoutSrc).toContain("Saltar al contenido principal");
    expect(dashboardSrc).not.toContain("Saltar al contenido principal");
    expect(dashboardSrc).toContain('id="contenido-principal"');
    expect(weeklySrc).not.toContain("franja(s) repetida(s)");
    expect(accessSrc).not.toContain("sesión(es) activa(s)");
    expect(accessSrc.toLowerCase()).not.toContain("hash");
  });

  it("permite eliminar una sesión sin reservas y bloquea borrar una con reservas (conservando historial)", async () => {
    const emptyCreated = await upsertSessionType(db, {
      title: "Sesión temporal",
      description: "Sesión de prueba sin reservas.",
      durationMinutes: 15,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: false,
      isActive: false,
    });
    expect(emptyCreated.ok).toBe(true);
    if (!emptyCreated.ok) return;

    // 1. Delete without bookings succeeds and removes row
    const deleted = await deleteSessionType(db, emptyCreated.id);
    expect(deleted.ok).toBe(true);
    const afterDelete = await db
      .prepare("SELECT id FROM session_types WHERE id = ?")
      .bind(emptyCreated.id)
      .first();
    expect(afterDelete).toBeNull();

    // 2. Delete with booking fails 409 and keeps row intact
    const withBooking = await upsertSessionType(db, {
      title: "Sesión con historial",
      description: "Sesión con una reserva registrada.",
      durationMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: false,
      isActive: true,
    });
    expect(withBooking.ok).toBe(true);
    if (!withBooking.ok) return;

    await db
      .prepare(
        `INSERT INTO bookings (
           id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
           status, status_token_hash, hold_expires_at,
           expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
           visitor_timezone, created_at, updated_at
         ) VALUES ('bk_hist_1', ?, '2027-01-10T18:00:00.000Z', '2027-01-10T18:30:00.000Z', '2027-01-10',
           'confirmed', 'hash_hist_1', '2027-01-10T17:45:00.000Z',
           'Sesión con historial', 'https://throne.com/goddessjuli', 100, 'EUR',
           'UTC', ?, ?)`
      )
      .bind(withBooking.id, BASE_NOW_ISO, BASE_NOW_ISO)
      .run();

    const overviewBefore = await getAdminOverview(db, { DB: db }, BASE_NOW_ISO);
    const rowOverview = overviewBefore.sessionTypes.find((s) => s.id === withBooking.id) as {
      bookings_count?: number;
    };
    expect(rowOverview?.bookings_count).toBe(1);

    const blocked = await deleteSessionType(db, withBooking.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.statusCode).toBe(409);
      expect(blocked.error.toLowerCase()).toContain("historial");
    }

    // Still intact and pausable/archivable
    const paused = await upsertSessionType(db, {
      id: withBooking.id,
      title: "Sesión con historial",
      description: "Sesión con una reserva registrada.",
      durationMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: false,
      isActive: false,
    });
    expect(paused.ok).toBe(true);

    // 3. Config guides never expose Google Cloud, Turnstile, or Cloudflare env var names
    const guidesSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/admin-settings-guides.ts"),
      "utf8"
    );
    const cardSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminIntegrationCard.tsx"),
      "utf8"
    );
    expect(guidesSrc + cardSrc).not.toMatch(
      /Google Cloud|Turnstile|Cloudflare|THRONE_PUBLIC_KEY_HEX|TELEGRAM_BOT_TOKEN|RESEND_API_KEY|GOOGLE_OAUTH_CLIENT_ID|TURNSTILE_SECRET_KEY/i
    );
    expect(guidesSrc).toContain("Pegala en Throne → Webhooks");
  });

  it("recuerda qué clientes ya pagaron In1tial para no cobrarlo otra vez y cobra la tarifa propia si la sesión la tiene", async () => {
    const client = await createManualClientWithPayment(db, { DB: db }, {
      alias: "Carlos",
      paidAt: "2027-01-01",
      amountMinor: 3085,
      currency: "EUR",
      paymentOrigin: "Throne manual",
      mode: "credit",
      initialPaid: true,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(client.ok).toBe(true);
    if (!client.ok) return;

    const prof = await getUserProfile(db, client.userId);
    expect(prof?.initialPaid).toBe(true);
    expect(prof?.hasVerifiedPayment).toBe(true);

    // Toggle off & back on via Juli admin action
    const off = await setClientInitialPaid(db, {
      userId: client.userId,
      paid: false,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(off.ok).toBe(true);
    expect((await getUserProfile(db, client.userId))?.initialPaid).toBe(false);

    const on = await setClientInitialPaid(db, {
      userId: client.userId,
      paid: true,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(on.ok).toBe(true);
    expect((await getUserProfile(db, client.userId))?.initialPaid).toBe(true);

    // 1. Session without extra tariff (included after In1tial) -> skips Throne hold, goes straight to manual_review for Juli
    const freeSession = await upsertSessionType(db, {
      title: "Charla post-In1tial",
      description: "Incluida tras In1tial.",
      durationMinutes: 15,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: false,
      isActive: true,
    });
    expect(freeSession.ok).toBe(true);
    if (!freeSession.ok) return;

    await createDateException(db, {
      sessionTypeId: freeSession.id,
      dateAr: "2027-01-12",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "20:00",
      capacityOverride: 1,
    });

    const availFree = await getWeeklyAvailability(db, {
      sessionTypeId: freeSession.id,
      weekStartAr: "2027-01-11",
      nowIso: BASE_NOW_ISO,
    });
    const freeSlot = availFree.days.find((d) => d.dateAr === "2027-01-12")?.slots[0];
    expect(freeSlot).toBeTruthy();

    const freeHold = await createBookingHold(db, {
      sessionTypeId: freeSession.id,
      slotStartUtc: freeSlot!.startUtc,
      userId: client.userId,
      nowIso: BASE_NOW_ISO,
    });
    expect(freeHold.ok).toBe(true);
    if (freeHold.ok) {
      expect(freeHold.booking.status).toBe("manual_review");
      expect(freeHold.booking.skipInitialPayment).toBe(true);
    }

    // 2. Session with its own custom Throne tariff -> still requires payment of that session's article
    const paidSession = await upsertSessionType(db, {
      title: "Videollamada VIP",
      description: "Sesión con artículo propio.",
      durationMinutes: 30,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: true,
      throneItemName: "Videollamada VIP 50",
      throneItemUrl: "https://throne.com/goddessjuli/item/VIP-50-ITEM",
      expectedAmountMinor: 5000,
      expectedCurrency: "EUR",
      isActive: true,
    });
    expect(paidSession.ok).toBe(true);
    if (!paidSession.ok) return;

    await createDateException(db, {
      sessionTypeId: paidSession.id,
      dateAr: "2027-01-13",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "20:00",
      capacityOverride: 1,
    });

    const availPaid = await getWeeklyAvailability(db, {
      sessionTypeId: paidSession.id,
      weekStartAr: "2027-01-11",
      nowIso: BASE_NOW_ISO,
    });
    const paidSlot = availPaid.days.find((d) => d.dateAr === "2027-01-13")?.slots[0];
    expect(paidSlot).toBeTruthy();

    const paidHold = await createBookingHold(db, {
      sessionTypeId: paidSession.id,
      slotStartUtc: paidSlot!.startUtc,
      userId: client.userId,
      nowIso: BASE_NOW_ISO,
    });
    expect(paidHold.ok).toBe(true);
    if (paidHold.ok) {
      expect(paidHold.booking.status).toBe("held");
      expect(paidHold.booking.skipInitialPayment).toBe(false);
      expect(paidHold.booking.expectedAmountMinor).toBe(5000);
      expect(paidHold.booking.throneItemName).toBe("Videollamada VIP 50");
    }

    // 3. Approving an In1tial booking auto-marks user as initial_paid_at
    const freshUser = await createManualClientWithPayment(db, { DB: db }, {
      alias: "Diego",
      paidAt: "2027-01-01",
      amountMinor: 100,
      currency: "EUR",
      paymentOrigin: "Otro",
      mode: "credit",
      initialPaid: false,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(freshUser.ok).toBe(true);
    if (!freshUser.ok) return;
    await db
      .prepare(
        `INSERT INTO bookings (
           id, session_type_id, slot_start_utc, slot_end_utc, slot_date_ar,
           status, status_token_hash, hold_expires_at,
           expected_item_name, expected_throne_url, expected_amount_minor, expected_currency,
           visitor_timezone, user_id, created_at, updated_at
         ) VALUES ('bk_init_1', ?, '2027-01-14T18:00:00.000Z', '2027-01-14T18:15:00.000Z', '2027-01-14',
           'manual_review', 'hash_init_1', '2027-01-14T17:45:00.000Z',
           'In1tial', 'https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6', 3085, 'EUR',
           'UTC', ?, ?, ?)`
      )
      .bind(freeSession.id, freshUser.userId, BASE_NOW_ISO, BASE_NOW_ISO)
      .run();
    const approved = await updateBookingStatusByAdmin(db, "bk_init_1", "approve", BASE_NOW_ISO);
    expect(approved.ok).toBe(true);
    expect((await getUserProfile(db, freshUser.userId))?.initialPaid).toBe(true);

    // 4. WITHOUT In1tial paid + session with its own tariff -> BLOCKED 403 (initial_required)
    const blockedNoInit = await createBookingHold(db, {
      sessionTypeId: paidSession.id,
      slotStartUtc: paidSlot!.startUtc,
      userId: client.userId === freshUser.userId ? null : null,
      nowIso: BASE_NOW_ISO,
    });
    expect(blockedNoInit.ok).toBe(false);
    if (!blockedNoInit.ok) {
      expect(blockedNoInit.statusCode).toBe(403);
      expect(blockedNoInit.code).toBe("initial_required");
    }

    // 5. Session whose own article IS In1tial: if client already paid In1tial -> NOT charged again!
    const initSession = await upsertSessionType(db, {
      title: "Acceso In1tial",
      description: "Tributo inicial.",
      durationMinutes: 15,
      bufferMinutes: 0,
      minNoticeHours: 1,
      requireThroneTribute: true,
      throneItemName: "In1tial",
      throneItemUrl: "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
      expectedAmountMinor: 3085,
      expectedCurrency: "EUR",
      isActive: true,
    });
    expect(initSession.ok).toBe(true);
    if (!initSession.ok) return;
    await createDateException(db, {
      sessionTypeId: initSession.id,
      dateAr: "2027-01-15",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "20:00",
      capacityOverride: 1,
    });
    const availInit = await getWeeklyAvailability(db, {
      sessionTypeId: initSession.id,
      weekStartAr: "2027-01-11",
      nowIso: BASE_NOW_ISO,
    });
    const initSlot = availInit.days.find((d) => d.dateAr === "2027-01-15")?.slots[0];
    expect(initSlot).toBeTruthy();

    const skipInitHold = await createBookingHold(db, {
      sessionTypeId: initSession.id,
      slotStartUtc: initSlot!.startUtc,
      userId: client.userId,
      nowIso: BASE_NOW_ISO,
    });
    expect(skipInitHold.ok).toBe(true);
    if (skipInitHold.ok) {
      expect(skipInitHold.booking.status).toBe("manual_review");
      expect(skipInitHold.booking.skipInitialPayment).toBe(true);
    }

    // 6. Auto-link by Telegram/email + manual merge preserving initialPaid & bookings
    const manualWithTg = await createManualClientWithPayment(db, { DB: db }, {
      alias: "Martín manual",
      email: "martin.real@example.com",
      telegramHandle: "@MartinSub",
      paidAt: "2027-01-02",
      amountMinor: 3085,
      currency: "EUR",
      paymentOrigin: "Throne manual",
      mode: "credit",
      initialPaid: true,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(manualWithTg.ok).toBe(true);
    if (!manualWithTg.ok) return;

    // A) Verified email helper ONLY matches verified email (never telegram)
    expect(await findExistingUserByVerifiedEmail(db, "MARTIN.REAL@example.com")).toBe(manualWithTg.userId);
    expect(await findExistingUserByVerifiedEmail(db, null)).toBeNull();

    // B) Spoofing telegram_handle OR unverified email via passkey registration MUST NOT inherit In1tial/history!
    const spoofKeyPair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    )) as CryptoKeyPair;
    const spoofJwk = (await crypto.subtle.exportKey("jwk", spoofKeyPair.publicKey)) as JsonWebKey;
    const pkStart = await startPreBookingPasskeyRegistration(db, {
      alias: "Impostor",
      email: "martin.real@example.com",
      telegramHandle: "@MartinSub",
      nowIso: BASE_NOW_ISO,
    });
    expect(pkStart.ok).toBe(true);
    if (!pkStart.ok) return;
    const clientDataB64 = Buffer.from(
      JSON.stringify({
        type: "webauthn.create",
        challenge: pkStart.challenge,
        origin: "https://goddess-juli.pages.dev",
      })
    ).toString("base64url");
    const pkDone = await completePasskeyRegistration(db, {
      challenge: pkStart.challenge,
      credentialId: "cred_spoof_1",
      publicKeyJwk: spoofJwk,
      clientDataJSON: clientDataB64,
      expectedOrigin: "https://goddess-juli.pages.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(pkDone.ok).toBe(true);
    if (!pkDone.ok) return;
    expect(pkDone.userId).not.toBe(manualWithTg.userId);
    const spoofProf = await getUserProfile(db, pkDone.userId);
    expect(spoofProf?.initialPaid).toBe(false);
    expect(spoofProf?.email).toBeNull();
    const spoofPays = await db
      .prepare("SELECT COUNT(*) AS cnt FROM manual_payments WHERE user_id = ?")
      .bind(pkDone.userId)
      .first<{ cnt: number }>();
    expect(spoofPays?.cnt).toBe(0);

    // C) Verified email via single-use magic link DOES auto-link to existing user row
    const magicReq = await requestPreBookingMagicLink(
      db,
      { DB: db, SITE_URL: "https://goddess-juli.pages.dev", ALLOW_DEV_ADMIN_BYPASS: "true" },
      {
        email: "martin.real@example.com",
        alias: "Martín verificado",
        nowIso: BASE_NOW_ISO,
      }
    );
    expect(magicReq.ok).toBe(true);
    if (!magicReq.ok || !magicReq.devMagicToken) return;
    const magicDone = await consumeMagicLink(db, magicReq.devMagicToken, BASE_NOW_ISO);
    expect(magicDone.ok).toBe(true);
    if (magicDone.ok) {
      expect(magicDone.userId).toBe(manualWithTg.userId);
    }

    // D) First-time anonymous visitor selecting In1tial session CAN hold & pay In1tial
    const anonInitHold = await createBookingHold(db, {
      sessionTypeId: initSession.id,
      slotStartUtc: initSlot!.startUtc,
      userId: null,
      nowIso: BASE_NOW_ISO,
    });
    expect(anonInitHold.ok).toBe(true);
    if (anonInitHold.ok) {
      expect(anonInitHold.booking.status).toBe("held");
      expect(anonInitHold.booking.skipInitialPayment).toBe(false);
    }

    // E) Distinct new account merged manually with manualWithTg preserves In1tial & payments
    const newAcct = await createManualClientWithPayment(db, { DB: db }, {
      alias: "Martín cuenta web",
      email: "martin.web@example.com",
      paidAt: "2027-01-03",
      amountMinor: 5000,
      currency: "EUR",
      paymentOrigin: "Otro",
      mode: "credit",
      initialPaid: false,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(newAcct.ok).toBe(true);
    if (!newAcct.ok) return;

    const merged = await mergeClientAccounts(db, {
      sourceUserId: manualWithTg.userId,
      targetUserId: newAcct.userId,
      adminEmail: "juli@test.dev",
      nowIso: BASE_NOW_ISO,
    });
    expect(merged.ok).toBe(true);
    const targetProf = await getUserProfile(db, newAcct.userId);
    expect(targetProf?.initialPaid).toBe(true);
    expect(targetProf?.telegramHandle?.toLowerCase()).toBe("@martinsub");
    const targetPays = await db
      .prepare("SELECT COUNT(*) AS cnt FROM manual_payments WHERE user_id = ?")
      .bind(newAcct.userId)
      .first<{ cnt: number }>();
    expect(targetPays?.cnt).toBe(2);

    // 7. UI guards: 2-tap confirmation for Quitar In1tial + explicit Telegram test wording
    const clientsListSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminClientsList.tsx"),
      "utf8"
    );
    expect(clientsListSrc).toContain('label="Quitar In1tial"');
    expect(clientsListSrc).toContain("AdminConfirmButton");
    const cardSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminIntegrationCard.tsx"),
      "utf8"
    );
    expect(cardSrc).toContain("conectado a Antonio (prueba)");
  });
});
