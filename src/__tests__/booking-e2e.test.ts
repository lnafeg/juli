import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDateException } from "../server/admin";
import {
  createBookingHold,
  expireStaleHolds,
  getBookingPublicStatus,
  getWeeklyAvailability,
} from "../server/bookings";
import { processOutbox } from "../server/outbox";
import { processThroneWebhook } from "../server/throne-webhook";
import type { AppEnv } from "../server/types";
import { generateThroneEd25519KeyPair, TestD1Database } from "./d1-test-harness";

const BASE_NOW_ISO = "2027-01-04T12:00:00.000Z";
const TARGET_WEEK_START = "2027-01-04";
const TARGET_SLOT_UTC = "2027-01-04T21:00:00.000Z";
const SESSION_TYPE_ID = "st_videocall_intro";
const THRONE_ITEM_NAME = "Videollamada 30 min con Juli";

describe("Reservas, concurrencia, expiración, webhook Throne Ed25519 y outbox", () => {
  let db: TestD1Database;
  let env: AppEnv;
  let throneSigner: Awaited<ReturnType<typeof generateThroneEd25519KeyPair>>;

  beforeEach(async () => {
    db = new TestD1Database();
    throneSigner = await generateThroneEd25519KeyPair();

    await db
      .prepare(
        "UPDATE session_types SET description = 'Videollamada privada de 30 minutos.', throne_item_name = ?, throne_item_url = 'https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6', expected_amount_minor = 3000, expected_currency = 'EUR', is_active = 1 WHERE id = ?"
      )
      .bind(THRONE_ITEM_NAME, SESSION_TYPE_ID)
      .run();
    // Explicitly enable weekly templates for recurring-slot tests (default is OFF after 0009)
    await db
      .prepare(
        `INSERT INTO host_settings (id, host_timezone, host_location_label, travel_notice, weekly_templates_enabled, updated_at)
         VALUES (1, 'America/Argentina/Buenos_Aires', 'Argentina', '', 1, ?)
         ON CONFLICT(id) DO UPDATE SET weekly_templates_enabled = 1`
      )
      .bind(BASE_NOW_ISO)
      .run();

    env = {
      DB: db,
      SITE_URL: "https://goddess-juli.pages.dev",
      BOOKING_HOLD_MINUTES: "15",
      THRONE_WEBHOOK_MAX_SKEW_SECONDS: "300",
      THRONE_PUBLIC_KEY_HEX: throneSigner.publicKeyHex,
      TELEGRAM_BOT_TOKEN: "bot-token-test",
      TELEGRAM_ADMIN_CHAT_ID: "999888777",
    };
  });

  afterEach(() => {
    db.close();
  });

  it("aparta una franja 15 min, guarda solo el hash del código, oculta identidad y bloquea IDOR", async () => {
    const before = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    const slot = before.days[0].slots.find((s) => s.startUtc === TARGET_SLOT_UTC);
    expect(slot?.status).toBe("libre");
    expect(slot?.capacity).toBe(1);

    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      visitorTimezone: "Europe/Madrid",
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;

    expect(held.booking.bookingCode).toMatch(/^GJ-[A-Z2-9]{8}$/);

    const rawRow = await db
      .prepare("SELECT code_hash, status_token_hash FROM bookings WHERE id = ?")
      .bind(held.booking.id)
      .first<{ code_hash: string; status_token_hash: string }>();
    expect(rawRow?.code_hash).not.toBe(held.booking.bookingCode);
    expect(rawRow?.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rawRow?.status_token_hash).not.toBe(held.booking.statusToken);

    const after = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    expect(JSON.stringify(after)).not.toContain(held.booking.bookingCode);
    expect(JSON.stringify(after)).not.toContain(held.booking.id);
    expect(after.days[0].slots.find((s) => s.startUtc === TARGET_SLOT_UTC)?.status).toBe("completo");

    const unauthorized = await getBookingPublicStatus(db, {
      bookingId: held.booking.id,
      statusToken: "wrong-token",
      nowIso: BASE_NOW_ISO,
    });
    expect(unauthorized.ok).toBe(false);
    if (!unauthorized.ok) expect(unauthorized.statusCode).toBe(401);
  });

  it("impide sobreventa del último cupo bajo concurrencia (solo 1 gana, el resto 409)", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        createBookingHold(db, {
          sessionTypeId: SESSION_TYPE_ID,
          slotStartUtc: TARGET_SLOT_UTC,
          visitorTimezone: "America/Argentina/Buenos_Aires",
          nowIso: BASE_NOW_ISO,
        })
      )
    );

    expect(attempts.filter((r) => r.ok)).toHaveLength(1);
    expect(attempts.filter((r) => !r.ok && r.statusCode === 409)).toHaveLength(4);
  });

  it("libera automáticamente el cupo cuando el apartado de 15 minutos expira", async () => {
    const first = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      nowIso: BASE_NOW_ISO,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const afterExpiryIso = "2027-01-04T12:16:00.000Z";
    expect(await expireStaleHolds(db, afterExpiryIso)).toBe(1);

    const second = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      nowIso: afterExpiryIso,
    });
    expect(second.ok).toBe(true);

    const oldRow = await db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .bind(first.booking.id)
      .first<{ status: string }>();
    expect(oldRow?.status).toBe("expired");
  });

  it("confirma con webhook Ed25519 sobre timestamp + '.' + rawBody, deduplica event_id y outbox reintenta sin revertir", async () => {
    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;

    const nowSec = Math.floor(Date.parse("2027-01-04T12:05:00.000Z") / 1000);
    const rawBody = JSON.stringify({
      contract_version: "1",
      event_id: "evt-valid-001",
      event_type: "gift_purchased",
      data: {
        gifter_username: "loyal_sub_ar",
        message: `Tributo para sesión ${held.booking.bookingCode}`,
        item_name: THRONE_ITEM_NAME,
        price: 3000,
        currency: "EUR",
      },
    });
    const sig = await throneSigner.sign(String(nowSec), rawBody, ".");

    const res = await processThroneWebhook(db, env, {
      rawBody,
      signatureHex: sig,
      timestampHeader: String(nowSec),
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe("confirmed");

    // Telegram fails -> booking remains confirmed and outbox schedules retry
    const failingFetch: typeof fetch = async () => new Response("upstream down", { status: 500 });
    expect((await processOutbox(db, env, failingFetch, "2027-01-04T12:05:01.000Z")).retried).toBe(1);

    const confirmedRow = await db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .bind(held.booking.id)
      .first<{ status: string }>();
    expect(confirmedRow?.status).toBe("confirmed");

    const sentPayloads: string[] = [];
    const okFetch: typeof fetch = async (_input, init) => {
      sentPayloads.push(String(init?.body ?? ""));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    expect((await processOutbox(db, env, okFetch, "2027-01-04T12:10:00.000Z")).sent).toBe(1);
    expect(sentPayloads[0]).toContain("Reserva confirmada");
    expect(sentPayloads[0]).not.toContain("@");
    expect(sentPayloads[0]).not.toContain("loyal_sub_ar");

    // Duplicate event_id is idempotent
    const dup = await processThroneWebhook(db, env, {
      rawBody,
      signatureHex: sig,
      timestampHeader: String(nowSec),
      nowIso: "2027-01-04T12:05:30.000Z",
    });
    expect(dup.statusCode).toBe(200);
    expect(dup.body.status).toBe("duplicate");
  });

  it("rechaza firma inválida, sin separador '.' o fuera de ventana anti-replay", async () => {
    const nowSec = Math.floor(Date.parse("2027-01-04T12:05:00.000Z") / 1000);
    const rawBody = JSON.stringify({
      contract_version: "1",
      event_id: "evt-bad-sig",
      event_type: "gift_purchased",
      data: { item_name: THRONE_ITEM_NAME, price: 3000, currency: "EUR" },
    });

    const sigNoDot = await throneSigner.sign(String(nowSec), rawBody, "");
    expect(
      (
        await processThroneWebhook(db, env, {
          rawBody,
          signatureHex: sigNoDot,
          timestampHeader: String(nowSec),
          nowIso: "2027-01-04T12:05:00.000Z",
        })
      ).statusCode
    ).toBe(401);

    expect(
      (
        await processThroneWebhook(db, env, {
          rawBody,
          signatureHex: "00".repeat(64),
          timestampHeader: String(nowSec),
          nowIso: "2027-01-04T12:05:00.000Z",
        })
      ).statusCode
    ).toBe(401);

    const oldTs = String(nowSec - 600);
    const oldSig = await throneSigner.sign(oldTs, rawBody, ".");
    const resReplay = await processThroneWebhook(db, env, {
      rawBody,
      signatureHex: oldSig,
      timestampHeader: oldTs,
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(resReplay.statusCode).toBe(401);
    expect(resReplay.body.reason).toBe("timestamp_outside_window");
  });

  it("envía a revisión manual si falta el código o hay discrepancia (NUNCA confirma solo por importe)", async () => {
    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;

    const nowSec = Math.floor(Date.parse("2027-01-04T12:05:00.000Z") / 1000);

    const bodyMissingCode = JSON.stringify({
      contract_version: "1",
      event_id: "evt-no-code-001",
      event_type: "gift_purchased",
      data: {
        gifter_username: "anon_buyer",
        message: "Para vos Juli",
        item_name: THRONE_ITEM_NAME,
        price: 3000,
        currency: "EUR",
      },
    });
    const res1 = await processThroneWebhook(db, env, {
      rawBody: bodyMissingCode,
      signatureHex: await throneSigner.sign(String(nowSec), bodyMissingCode, "."),
      timestampHeader: String(nowSec),
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(res1.statusCode).toBe(200);
    expect(res1.body.status).toBe("manual_review");
    expect(res1.body.reason).toBe("missing_booking_code_in_message");

    // Hold MUST remain unconfirmed
    const holdRow = await db
      .prepare("SELECT status FROM bookings WHERE id = ?")
      .bind(held.booking.id)
      .first<{ status: string }>();
    expect(holdRow?.status).toBe("held");

    // Right code, wrong amount -> manual_review
    const bodyWrongAmount = JSON.stringify({
      contract_version: "1",
      event_id: "evt-wrong-amt-002",
      event_type: "gift_purchased",
      data: {
        message: held.booking.bookingCode,
        item_name: THRONE_ITEM_NAME,
        price: 2500,
        currency: "EUR",
      },
    });
    const res2 = await processThroneWebhook(db, env, {
      rawBody: bodyWrongAmount,
      signatureHex: await throneSigner.sign(String(nowSec), bodyWrongAmount, "."),
      timestampHeader: String(nowSec),
      nowIso: "2027-01-04T12:05:05.000Z",
    });
    expect(res2.statusCode).toBe(200);
    expect(res2.body.status).toBe("manual_review");
    expect(res2.body.reason).toBe("amount_mismatch");
  });

  it("impide mostrar o reservar sesiones que todavía tienen artículo placeholder de Throne", async () => {
    // st_drain_session comes seeded with '[COMPLETAR POR JULI:...' and is_active = 0
    await db
      .prepare("UPDATE session_types SET is_active = 1 WHERE id = 'st_drain_session'")
      .run();

    const avail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      nowIso: BASE_NOW_ISO,
    });
    expect(avail.sessionTypes.some((s) => s.id === "st_drain_session")).toBe(false);

    const blockedHold = await createBookingHold(db, {
      sessionTypeId: "st_drain_session",
      slotStartUtc: "2027-01-06T00:00:00.000Z",
      nowIso: BASE_NOW_ISO,
    });
    expect(blockedHold.ok).toBe(false);
    if (!blockedHold.ok) expect(blockedHold.statusCode).toBe(409);
  });

  it("permite liberar una fecha puntual con su propia zona horaria (incluso cruzando medianoche UTC)", async () => {
    // Release Sunday 2027-01-10 in Europe/Madrid (UTC+1) at 00:30-01:30 Madrid
    // which equals 2027-01-09T23:30:00.000Z (Saturday 20:30 in Argentina!)
    const created = await createDateException(db, {
      sessionTypeId: SESSION_TYPE_ID,
      dateAr: "2027-01-10",
      isClosed: false,
      startTimeAr: "00:30",
      endTimeAr: "01:30",
      capacityOverride: 2,
      hostTimezone: "Europe/Madrid",
      hostLocationLabel: "España",
      reason: "Fecha puntual en Europa",
    });
    expect(created.ok).toBe(true);

    const avail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START, // 2027-01-04..2027-01-10
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    const sunday = avail.days.find((d) => d.dateAr === "2027-01-10");
    expect(sunday?.hostTimezone).toBe("Europe/Madrid");
    expect(sunday?.hostLocationLabel).toBe("España");
    expect(sunday?.slots[0]?.startUtc).toBe("2027-01-09T23:30:00.000Z");
    expect(sunday?.slots[0]?.startTimeAr).toBe("00:30");
    expect(sunday?.slots[0]?.capacity).toBe(2);

    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: "2027-01-09T23:30:00.000Z",
      visitorTimezone: "Europe/Madrid",
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (held.ok) {
      expect(held.booking.slotDateAr).toBe("2027-01-10");
      expect(held.booking.slotTimeAr).toBe("00:30");
      expect(held.booking.hostLocationLabel).toBe("España");
    }
  });

  it("muestra y permite reservar fechas liberadas en upcomingDays aunque NO exista ninguna plantilla semanal", async () => {
    // Delete all recurring weekly templates
    await db.prepare("DELETE FROM weekly_templates").run();

    // Release a single date 30 days after BASE_NOW_ISO (2027-02-03) in Europe/Madrid
    const created = await createDateException(db, {
      sessionTypeId: SESSION_TYPE_ID,
      dateAr: "2027-02-03",
      isClosed: false,
      startTimeAr: "18:00",
      endTimeAr: "19:30",
      capacityOverride: 1,
      hostTimezone: "Europe/Madrid",
      hostLocationLabel: "España",
      reason: "Solo este día",
    });
    expect(created.ok).toBe(true);

    const avail = await getWeeklyAvailability(db, {
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    expect(avail.upcomingDays).toHaveLength(1);
    expect(avail.upcomingDays[0]?.dateAr).toBe("2027-02-03");
    expect(avail.upcomingDays[0]?.hostLocationLabel).toBe("España");
    expect(avail.upcomingDays[0]?.slots.length).toBeGreaterThan(0);

    const firstSlot = avail.upcomingDays[0].slots[0];
    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: firstSlot.startUtc,
      visitorTimezone: "Europe/Madrid",
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (held.ok) {
      expect(held.booking.slotDateAr).toBe("2027-02-03");
      expect(held.booking.hostLocationLabel).toBe("España");
    }
  });
});
