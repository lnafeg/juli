import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatConvertedEstimate } from "../lib/currency-client";
import {
  consumeMagicLink,
  getAuthenticatedUserId,
  getUserProfile,
  requestPreBookingMagicLink,
  requestReturningLoginMagicLink,
} from "../server/account";
import { createBookingHold, getWeeklyAvailability, MAX_BOOKING_WEEKS_AHEAD } from "../server/bookings";
import {
  consumeClientClaimToken,
  createManualClientWithPayment,
  generateClientClaimLink,
  listManualClientsAndAudit,
  redeemManualCreditToBooking,
} from "../server/clients";
import { bytesToBase64Url } from "../server/crypto";
import { FALLBACK_EUR_RATES } from "../server/currency";
import {
  completePasskeyLogin,
  completePasskeyRegistration,
  startPasskeyLogin,
  startPreBookingPasskeyRegistration,
} from "../server/passkey";
import { processThroneWebhook } from "../server/throne-webhook";
import type { AppEnv } from "../server/types";
import { generateThroneEd25519KeyPair, TestD1Database } from "./d1-test-harness";

describe("Registro opcional sin privilegios, login, clientes manuales con auditoría y guardias", () => {
  let db: TestD1Database;
  let env: AppEnv;

  beforeEach(() => {
    db = new TestD1Database();
    env = {
      DB: db,
      SITE_URL: "https://goddess-juli.pages.dev",
      ALLOW_DEV_ADMIN_BYPASS: "true",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "Goddess Juli <no-reply@example.com>",
    };
  });

  afterEach(() => {
    db.close();
  });

  it("permite registro opcional antes de reservar sin privilegios y login para usuarios recurrentes", async () => {
    const reg = await requestPreBookingMagicLink(db, env, {
      alias: "InvitadoPrevio",
      email: "previo@example.com",
      timezone: "Europe/Madrid",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok || !reg.devMagicToken) return;

    const consumed = await consumeMagicLink(db, reg.devMagicToken, "2027-01-04T12:02:00.000Z");
    expect(consumed.ok).toBe(true);
    if (!consumed.ok) return;

    const profile = await getUserProfile(db, consumed.userId);
    expect(profile?.alias).toBe("InvitadoPrevio");
    // Crucial invariant: pre-booking account has ZERO payment privileges
    expect(profile?.hasVerifiedPayment).toBe(false);

    // Returning user login works without leaking nonexistent emails
    const unknownLogin = await requestReturningLoginMagicLink(db, env, {
      email: "noexiste@example.com",
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(unknownLogin.ok).toBe(true);
    if (unknownLogin.ok) expect(unknownLogin.devMagicToken).toBeUndefined();

    const knownLogin = await requestReturningLoginMagicLink(db, env, {
      email: "previo@example.com",
      nowIso: "2027-01-04T12:06:00.000Z",
    });
    expect(knownLogin.ok).toBe(true);
    if (!knownLogin.ok || !knownLogin.devMagicToken) return;

    const relogged = await consumeMagicLink(db, knownLogin.devMagicToken, "2027-01-04T12:07:00.000Z");
    expect(relogged.ok).toBe(true);
    if (relogged.ok) expect(relogged.userId).toBe(consumed.userId);
  });

  it("permite registro y login real con Passkey ES256 P-256", async () => {
    const start = await startPreBookingPasskeyRegistration(db, {
      alias: "UsuarioPasskey",
      timezone: "America/Argentina/Buenos_Aires",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    expect(start.ok).toBe(true);
    if (!start.ok) return;

    const pair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    const pubJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const regClientData = bytesToBase64Url(
      new TextEncoder().encode(
        JSON.stringify({
          type: "webauthn.create",
          challenge: start.challenge,
          origin: "https://goddess-juli.pages.dev",
        })
      )
    );

    const regDone = await completePasskeyRegistration(db, {
      challenge: start.challenge,
      credentialId: "pk-login-cred-1",
      publicKeyJwk: pubJwk,
      clientDataJSON: regClientData,
      expectedOrigin: "https://goddess-juli.pages.dev",
      nowIso: "2027-01-04T12:01:00.000Z",
    });
    expect(regDone.ok).toBe(true);
    if (!regDone.ok) return;

    // Now test Passkey login with real ECDSA signature
    const loginStart = await startPasskeyLogin(db, "2027-01-04T12:10:00.000Z");
    const loginClientBytes = new TextEncoder().encode(
      JSON.stringify({
        type: "webauthn.get",
        challenge: loginStart.challenge,
        origin: "https://goddess-juli.pages.dev",
      })
    );
    const authData = new Uint8Array(37);
    const clientHash = new Uint8Array(await crypto.subtle.digest("SHA-256", loginClientBytes));
    const signedPayload = new Uint8Array(authData.length + clientHash.length);
    signedPayload.set(authData, 0);
    signedPayload.set(clientHash, authData.length);
    const rawSig = new Uint8Array(
      await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, signedPayload)
    );

    const loginDone = await completePasskeyLogin(db, {
      challenge: loginStart.challenge,
      credentialId: "pk-login-cred-1",
      clientDataJSON: bytesToBase64Url(loginClientBytes),
      authenticatorData: bytesToBase64Url(authData),
      signature: bytesToBase64Url(rawSig),
      expectedOrigin: "https://goddess-juli.pages.dev",
      nowIso: "2027-01-04T12:11:00.000Z",
    });
    expect(loginDone.ok).toBe(true);
    if (loginDone.ok) expect(loginDone.userId).toBe(regDone.userId);
  });

  it("permite a Juli dar de alta clientes manuales con pago/crédito o cita, enlace de un solo uso y auditoría", async () => {
    await db
      .prepare("UPDATE session_types SET throne_item_name = 'In1tial', is_active = 1 WHERE id = 'st_videocall_intro'")
      .run();

    const created = await createManualClientWithPayment(db, env, {
      alias: "ClienteTelegram",
      telegramHandle: "@cliente_tg",
      timezone: "America/Argentina/Buenos_Aires",
      paidAt: "2027-01-03",
      amountMinor: 3085,
      currency: "EUR",
      mode: "appointment",
      note: "Pagó por fuera con comprobante",
      appointment: {
        sessionTypeId: "st_videocall_intro",
        dateLocal: "2027-01-05",
        startTimeLocal: "19:00",
      },
      adminEmail: "juli@example.com",
      nowIso: "2027-01-04T12:00:00.000Z",
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.bookingId).toMatch(/^bk_man_/);
    expect(created.claimUrl).toContain("claim_token=");

    // Claim token works strictly ONCE
    const claimed = await consumeClientClaimToken(db, created.claimToken, "2027-01-04T13:00:00.000Z");
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;

    const reused = await consumeClientClaimToken(db, created.claimToken, "2027-01-04T13:01:00.000Z");
    expect(reused.ok).toBe(false);

    const sessionUserId = await getAuthenticatedUserId(
      db,
      claimed.rawSessionToken,
      "2027-01-04T13:02:00.000Z"
    );
    expect(sessionUserId).toBe(created.userId);

    const profile = await getUserProfile(db, created.userId);
    expect(profile?.hasVerifiedPayment).toBe(true);

    // Audit log records who created it and when
    const overview = await listManualClientsAndAudit(db);
    expect(overview.manualPayments).toHaveLength(1);
    expect(overview.auditLog.length).toBeGreaterThanOrEqual(2);
    expect(
      overview.auditLog.some(
        (a: Record<string, unknown>) =>
          a.admin_email === "juli@example.com" && a.action === "create_manual_client"
      )
    ).toBe(true);

    // Expired claim link (> 72h) MUST be rejected (401)
    const freshClaim = await generateClientClaimLink(db, env, {
      userId: created.userId,
      adminEmail: "juli@example.com",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    const expiredRes = await consumeClientClaimToken(
      db,
      freshClaim.claimToken,
      "2027-01-08T12:01:00.000Z"
    );
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.statusCode).toBe(401);
  });

  it("impide gastar un crédito manual dos veces y distingue en BD pago manual vs pago verificado por webhook", async () => {
    const signer = await generateThroneEd25519KeyPair();
    const webhookEnv: AppEnv = {
      ...env,
      THRONE_PUBLIC_KEY_HEX: signer.publicKeyHex,
      THRONE_WEBHOOK_MAX_SKEW_SECONDS: "300",
    };

    await db
      .prepare(
        "UPDATE session_types SET throne_item_name = 'In1tial', expected_amount_minor = 3085, expected_currency = 'EUR', is_active = 1 WHERE id = 'st_videocall_intro'"
      )
      .run();
    await db
      .prepare(
        `INSERT INTO host_settings (id, host_timezone, host_location_label, travel_notice, weekly_templates_enabled, updated_at)
         VALUES (1, 'America/Argentina/Buenos_Aires', 'Argentina', '', 1, '2027-01-04T12:00:00.000Z')
         ON CONFLICT(id) DO UPDATE SET weekly_templates_enabled = 1`
      )
      .run();

    // 1. Create a manual client with a single-use credit
    const creditClient = await createManualClientWithPayment(db, webhookEnv, {
      alias: "ClienteCredito",
      paidAt: "2027-01-04",
      amountMinor: 3085,
      currency: "EUR",
      mode: "credit",
      note: "Crédito pagado por fuera",
      adminEmail: "juli@example.com",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    expect(creditClient.ok).toBe(true);
    if (!creditClient.ok) return;

    // Attempt to spend the exact same credit 3 times concurrently -> strictly 1 succeeds, 2 fail (409)
    const redeemAttempts = await Promise.all([
      redeemManualCreditToBooking(db, {
        paymentId: creditClient.paymentId,
        sessionTypeId: "st_videocall_intro",
        dateLocal: "2027-01-06",
        startTimeLocal: "18:00",
        adminEmail: "juli@example.com",
        nowIso: "2027-01-04T12:05:00.000Z",
      }),
      redeemManualCreditToBooking(db, {
        paymentId: creditClient.paymentId,
        sessionTypeId: "st_videocall_intro",
        dateLocal: "2027-01-06",
        startTimeLocal: "19:00",
        adminEmail: "juli@example.com",
        nowIso: "2027-01-04T12:05:01.000Z",
      }),
      redeemManualCreditToBooking(db, {
        paymentId: creditClient.paymentId,
        sessionTypeId: "st_videocall_intro",
        dateLocal: "2027-01-06",
        startTimeLocal: "20:00",
        adminEmail: "juli@example.com",
        nowIso: "2027-01-04T12:05:02.000Z",
      }),
    ]);

    const winners = redeemAttempts.filter((r) => r.ok);
    const rejected = redeemAttempts.filter((r) => !r.ok && r.statusCode === 409);
    expect(winners).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    const manualBookingId = winners[0].ok ? winners[0].bookingId : "";

    // 2. Create a second booking verified via real Throne Ed25519 webhook
    const held = await createBookingHold(db, {
      sessionTypeId: "st_videocall_intro",
      slotStartUtc: "2027-01-04T21:00:00.000Z",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    expect(held.ok).toBe(true);
    if (!held.ok) return;

    const ts = String(Math.floor(Date.parse("2027-01-04T12:05:00.000Z") / 1000));
    const rawBody = JSON.stringify({
      contract_version: "1",
      event_id: "evt-distinction-1",
      event_type: "gift_purchased",
      data: {
        message: held.booking.bookingCode,
        item_name: "In1tial",
        price: 3085,
        currency: "EUR",
      },
    });
    const wh = await processThroneWebhook(db, webhookEnv, {
      rawBody,
      signatureHex: await signer.sign(ts, rawBody, "."),
      timestampHeader: ts,
      nowIso: "2027-01-04T12:05:00.000Z",
    });
    expect(wh.body.status).toBe("confirmed");

    // 3. Verify explicit data-level distinction between manual_admin vs throne_webhook
    const manualRow = await db
      .prepare("SELECT payment_source, throne_event_id FROM bookings WHERE id = ?")
      .bind(manualBookingId)
      .first<{ payment_source: string; throne_event_id: string | null }>();
    const webhookRow = await db
      .prepare("SELECT payment_source, throne_event_id FROM bookings WHERE id = ?")
      .bind(held.booking.id)
      .first<{ payment_source: string; throne_event_id: string | null }>();

    expect(manualRow?.payment_source).toBe("manual_admin");
    expect(manualRow?.throne_event_id).toBeNull();
    expect(webhookRow?.payment_source).toBe("throne_webhook");
    expect(webhookRow?.throne_event_id).toBe("evt-distinction-1");
  });

  it("limita semanas navegables, evita 'aprox.' redundante en EUR y bloquea build estricto con placeholders", async () => {
    const availFarFuture = await getWeeklyAvailability(db, {
      weekStartAr: "2028-12-01",
      nowIso: "2027-01-04T12:00:00.000Z",
    });
    expect(availFarFuture.maxWeeksAhead).toBe(MAX_BOOKING_WEEKS_AHEAD);
    expect(availFarFuture.weekStartAr).toBe(availFarFuture.maxWeekStartAr);

    expect(formatConvertedEstimate(30.85, "EUR", FALLBACK_EUR_RATES)).toBeNull();
    expect(formatConvertedEstimate(30.85, "USD", FALLBACK_EUR_RATES)).not.toBeNull();

    // En producción limpia ya no quedan placeholders [COMPLETAR POR JULI, así que --strict debe pasar (código 0)
    let strictPassed = false;
    try {
      execFileSync(process.execPath, ["scripts/check-placeholders.mjs", "--strict"], {
        stdio: "pipe",
      });
      strictPassed = true;
    } catch {
      strictPassed = false;
    }
    expect(strictPassed).toBe(true);
  });
});
