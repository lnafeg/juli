import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  consumeMagicLink,
  deleteUserAccount,
  getAuthenticatedUserId,
  getUserProfile,
  requestPostPaymentMagicLink,
  updateUserProfile,
} from "../server/account";
import {
  createDateException,
  createWeeklyTemplate,
  getAdminOverview,
  updateBookingStatusByAdmin,
  updateHostSettings,
  updateWeeklyTemplate,
  upsertSessionType,
} from "../server/admin";
import { createBookingHold, getWeeklyAvailability } from "../server/bookings";
import { bytesToBase64Url } from "../server/crypto";
import { getExchangeRates } from "../server/currency";
import { completePasskeyRegistration, startPasskeyRegistration } from "../server/passkey";
import {
  checkRateLimit,
  verifyCloudflareAccessAdmin,
  verifyTurnstileToken,
} from "../server/security";
import { processThroneWebhook } from "../server/throne-webhook";
import type { AppEnv } from "../server/types";
import {
  generateAccessJwtHelper,
  generateThroneEd25519KeyPair,
  TestD1Database,
} from "./d1-test-harness";

const BASE_NOW_ISO = "2027-01-04T12:00:00.000Z";
const TARGET_WEEK_START = "2027-01-04";
const TARGET_SLOT_UTC = "2027-01-04T21:00:00.000Z";
const SESSION_TYPE_ID = "st_videocall_intro";
const THRONE_ITEM_NAME = "Videollamada 30 min con Juli";

describe("Cuentas post-pago (Magic Link + Passkey), Panel Admin (Cloudflare Access) y FX", () => {
  let db: TestD1Database;
  let env: AppEnv;
  let throneSigner: Awaited<ReturnType<typeof generateThroneEd25519KeyPair>>;

  beforeEach(async () => {
    db = new TestD1Database();
    throneSigner = await generateThroneEd25519KeyPair();

    await db
      .prepare(
        "UPDATE session_types SET throne_item_name = ?, expected_amount_minor = 3000, expected_currency = 'EUR', is_active = 1 WHERE id = ?"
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
      TURNSTILE_SECRET_KEY: "test_secret",
      TURNSTILE_BYPASS_TOKEN: "dev-turnstile-bypass-ok",
      CF_ACCESS_TEAM_DOMAIN: "juli-team.cloudflareaccess.com",
      CF_ACCESS_AUD: "test-aud-12345",
      ADMIN_ALLOWED_EMAILS: "juli@example.com",
      ALLOW_DEV_ADMIN_BYPASS: "false",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "Goddess Juli <no-reply@example.com>",
    };
  });

  afterEach(() => {
    db.close();
  });

  it("habilita registro (enlace mágico + passkey) SOLO tras pago confirmado y borra todos los datos al solicitarlo", async () => {
    const held = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: TARGET_SLOT_UTC,
      nowIso: BASE_NOW_ISO,
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;

    // Pre-payment registration MUST be rejected (403)
    const prePay = await requestPostPaymentMagicLink(db, env, {
      bookingId: held.booking.id,
      statusToken: held.booking.statusToken,
      email: "sub@example.com",
      alias: "Tributador",
      nowIso: "2027-01-04T12:03:00.000Z",
    });
    expect(prePay.ok).toBe(false);
    if (!prePay.ok) expect(prePay.statusCode).toBe(403);

    // Confirm via valid Throne webhook
    const nowSec = Math.floor(Date.parse("2027-01-04T12:04:00.000Z") / 1000);
    const rawBody = JSON.stringify({
      contract_version: "1",
      event_id: "evt-account-ok",
      event_type: "gift_purchased",
      data: {
        message: held.booking.bookingCode,
        item_name: THRONE_ITEM_NAME,
        price: 3000,
        currency: "EUR",
      },
    });
    const wh = await processThroneWebhook(db, env, {
      rawBody,
      signatureHex: await throneSigner.sign(String(nowSec), rawBody, "."),
      timestampHeader: String(nowSec),
      nowIso: "2027-01-04T12:04:00.000Z",
    });
    expect(wh.body.status).toBe("confirmed");

    // Request magic link after confirmation (token stored as hash only)
    const devEnv: AppEnv = { ...env, ALLOW_DEV_ADMIN_BYPASS: "true" };
    const mlReq = await requestPostPaymentMagicLink(db, devEnv, {
      bookingId: held.booking.id,
      statusToken: held.booking.statusToken,
      email: "sub@example.com",
      alias: "Mateo",
      telegramHandle: "mateo_sub",
      timezone: "America/Argentina/Buenos_Aires",
      limitsNotes: "Solo online",
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(mlReq.ok).toBe(true);
    if (!mlReq.ok || !mlReq.devMagicToken) return;

    // Single-use magic link consumption
    const consumed = await consumeMagicLink(db, mlReq.devMagicToken, "2027-01-04T12:06:00.000Z");
    expect(consumed.ok).toBe(true);
    if (!consumed.ok) return;

    const reused = await consumeMagicLink(db, mlReq.devMagicToken, "2027-01-04T12:07:00.000Z");
    expect(reused.ok).toBe(false);

    // Session & profile update
    const userId = await getAuthenticatedUserId(
      db,
      consumed.rawSessionToken,
      "2027-01-04T12:08:00.000Z"
    );
    expect(userId).toBe(consumed.userId);
    expect(
      (
        await updateUserProfile(db, userId!, {
          alias: "Mateo Actualizado",
          telegramHandle: "@mateo_new",
          limitsNotes: "Sin exposición pública",
        })
      ).ok
    ).toBe(true);

    // Real ES256 P-256 Passkey registration
    const pkStart = await startPasskeyRegistration(db, {
      bookingId: held.booking.id,
      statusToken: held.booking.statusToken,
      alias: "Mateo Passkey",
      nowIso: "2027-01-04T12:09:00.000Z",
    });
    expect(pkStart.ok).toBe(true);
    if (!pkStart.ok) return;

    const ecPair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    const pubJwk = await crypto.subtle.exportKey("jwk", ecPair.publicKey);
    const clientDataJSON = bytesToBase64Url(
      new TextEncoder().encode(
        JSON.stringify({
          type: "webauthn.create",
          challenge: pkStart.challenge,
          origin: "https://goddess-juli.pages.dev",
        })
      )
    );
    const pkDone = await completePasskeyRegistration(db, {
      challenge: pkStart.challenge,
      credentialId: "cred-test-001",
      publicKeyJwk: pubJwk,
      clientDataJSON,
      expectedOrigin: "https://goddess-juli.pages.dev",
      nowIso: "2027-01-04T12:09:30.000Z",
    });
    expect(pkDone.ok).toBe(true);

    // Self-service full deletion
    await deleteUserAccount(db, userId!);
    expect(await getUserProfile(db, userId!)).toBeNull();
    expect(
      await getAuthenticatedUserId(db, consumed.rawSessionToken, "2027-01-04T12:10:00.000Z")
    ).toBeNull();
  });

  it("protege /api/admin con JWT Cloudflare Access RS256, aplica excepciones, Turnstile, rate limit y fallback FX", async () => {
    const access = await generateAccessJwtHelper(env.CF_ACCESS_TEAM_DOMAIN!, env.CF_ACCESS_AUD!);

    // Without JWT (and even with spoofed dev header/cookie while bypass is false) -> MUST fail closed
    expect(
      (
        await verifyCloudflareAccessAdmin(
          new Request("https://goddess-juli.pages.dev/api/admin/overview", {
            headers: {
              "X-Dev-Admin-Email": "juli@example.com",
              Cookie: "DEV_ADMIN_EMAIL=juli@example.com",
            },
          }),
          env
        )
      ).authorized
    ).toBe(false);

    // Without Access env vars configured -> MUST fail closed
    expect(
      (
        await verifyCloudflareAccessAdmin(
          new Request("https://goddess-juli.pages.dev/api/admin/overview"),
          { DB: db }
        )
      ).authorized
    ).toBe(false);

    const validJwt = await access.signJwt("juli@example.com");
    const authReq = new Request("https://goddess-juli.pages.dev/api/admin/overview", {
      headers: { "Cf-Access-Jwt-Assertion": validJwt },
    });
    const jwksFetch: typeof fetch = async () =>
      new Response(JSON.stringify(access.jwks), { status: 200 });
    const authRes = await verifyCloudflareAccessAdmin(authReq, env, jwksFetch);
    expect(authRes.authorized).toBe(true);
    expect(authRes.email).toBe("juli@example.com");

    const createdType = await upsertSessionType(db, {
      slug: "sesion-vip",
      title: "Sesión VIP 45 min",
      description: "Sesión extensa",
      durationMinutes: 45,
      bufferMinutes: 15,
      minNoticeHours: 2,
      defaultCapacity: 1,
      throneItemName: "Sesión VIP 45",
      throneItemUrl: "https://throne.com/goddessjuli/item/vip-45-test",
      expectedAmountMinor: 8000,
      expectedCurrency: "EUR",
    });
    expect(createdType.ok).toBe(true);
    if (!createdType.ok) return;

    expect(
      (
        await createWeeklyTemplate(db, {
          sessionTypeId: createdType.id,
          dayOfWeek: 1,
          startTimeAr: "18:00",
          endTimeAr: "20:00",
        })
      ).ok
    ).toBe(true);

    expect(
      (
        await createDateException(db, {
          sessionTypeId: SESSION_TYPE_ID,
          dateAr: "2027-01-04",
          isClosed: true,
          reason: "Feriado",
        })
      ).ok
    ).toBe(true);

    const closedCheck = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    expect(closedCheck.days[0].slots.every((s) => s.status === "cerrado")).toBe(true);

    expect((await checkRateLimit(db, "booking_hold", "1.2.3.4", 2, 60, 1000)).allowed).toBe(true);
    expect((await checkRateLimit(db, "booking_hold", "1.2.3.4", 2, 60, 2000)).allowed).toBe(true);
    expect((await checkRateLimit(db, "booking_hold", "1.2.3.4", 2, 60, 3000)).allowed).toBe(false);

    expect((await verifyTurnstileToken("dev-turnstile-bypass-ok", "1.2.3.4", env)).ok).toBe(true);
    expect((await verifyTurnstileToken("", "1.2.3.4", env)).ok).toBe(false);

    const fxFallback = await getExchangeRates(env, async () => new Response("err", { status: 503 }));
    expect(fxFallback.officialInitialEur).toBe(30.85);
    expect(fxFallback.source).toBe("fallback");

    // Travel mode outside Argentina (Europe/Madrid UTC+1 in January -> 18:00 local = 17:00 UTC)
    const travel = await updateHostSettings(db, {
      hostTimezone: "Europe/Madrid",
      hostLocationLabel: "Madrid, España",
      travelNotice: "De viaje en Madrid hasta el 15",
    });
    expect(travel.ok).toBe(true);

    // Update weekly template capacity for Monday (wt_vc_mon) from 1 to 3
    expect(
      (await updateWeeklyTemplate(db, { id: "wt_vc_mon", capacityOverride: 3 })).ok
    ).toBe(true);

    // Remove the holiday exception on 2027-01-04 to inspect live Madrid slots & capacity 3
    await db.prepare("DELETE FROM date_exceptions WHERE date_ar = '2027-01-04'").run();

    const madridAvail = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    expect(madridAvail.hostTimezone).toBe("Europe/Madrid");
    expect(madridAvail.hostLocationLabel).toBe("Madrid, España");
    expect(madridAvail.travelNotice).toBe("De viaje en Madrid hasta el 15");

    const firstMadridSlot = madridAvail.days[0].slots[0];
    expect(firstMadridSlot.startTimeAr).toBe("18:00");
    expect(firstMadridSlot.startUtc).toBe("2027-01-04T17:00:00.000Z");
    expect(firstMadridSlot.capacity).toBe(3);

    // Book 1 of 3 seats -> status becomes 'quedan_x' with remaining = 2
    const oneSeat = await createBookingHold(db, {
      sessionTypeId: SESSION_TYPE_ID,
      slotStartUtc: firstMadridSlot.startUtc,
      nowIso: BASE_NOW_ISO,
    });
    expect(oneSeat.ok).toBe(true);

    const afterOne = await getWeeklyAvailability(db, {
      weekStartAr: TARGET_WEEK_START,
      sessionTypeId: SESSION_TYPE_ID,
      nowIso: BASE_NOW_ISO,
    });
    const updatedMadridSlot = afterOne.days[0].slots[0];
    expect(updatedMadridSlot.status).toBe("quedan_x");
    expect(updatedMadridSlot.remaining).toBe(2);

    const overview = await getAdminOverview(db, BASE_NOW_ISO);
    expect(overview.hostSettings.hostTimezone).toBe("Europe/Madrid");
    expect(overview.sessionTypes.length).toBeGreaterThanOrEqual(3);
    expect((await updateBookingStatusByAdmin(db, "bk_nonexistent", "approve")).ok).toBe(false);
  });
});
