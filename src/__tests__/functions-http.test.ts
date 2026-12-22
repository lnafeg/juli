import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { onRequestGet as getAvailability } from "../../functions/api/availability";
import { onRequestGet as getCurrency } from "../../functions/api/currency";
import { onRequestPost as postBooking } from "../../functions/api/bookings/index";
import { onRequestGet as getBookingStatus } from "../../functions/api/bookings/[id]";
import { onRequestPost as postThroneWebhook } from "../../functions/api/webhooks/throne";
import { onRequestGet as getAdminOverviewFn } from "../../functions/api/admin/overview";
import { onRequestGet as getAccountMe } from "../../functions/api/account/me";
import type { PagesFunctionContext } from "../../functions/_types";
import type { AppEnv } from "../server/types";
import { generateThroneEd25519KeyPair, TestD1Database } from "./d1-test-harness";

function makeContext(
  request: Request,
  env: AppEnv,
  params: Record<string, string> = {}
): { ctx: PagesFunctionContext; pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    ctx: {
      request,
      env,
      params,
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
    },
  };
}

describe("Cierre HTTP de Cloudflare Pages Functions (cabeceras, códigos y guardias)", () => {
  let db: TestD1Database;
  let env: AppEnv;
  let throneSigner: Awaited<ReturnType<typeof generateThroneEd25519KeyPair>>;

  beforeEach(async () => {
    db = new TestD1Database();
    throneSigner = await generateThroneEd25519KeyPair();

    await db
      .prepare(
        "UPDATE session_types SET throne_item_name = 'Videollamada Test', is_active = 1 WHERE id = 'st_videocall_intro'"
      )
      .run();

    env = {
      DB: db,
      SITE_URL: "https://goddess-juli.pages.dev",
      BOOKING_HOLD_MINUTES: "15",
      THRONE_WEBHOOK_MAX_SKEW_SECONDS: "300",
      THRONE_PUBLIC_KEY_HEX: throneSigner.publicKeyHex,
      TURNSTILE_BYPASS_TOKEN: "test-turnstile-ok-123",
      ALLOW_DEV_ADMIN_BYPASS: "false",
    };
  });

  afterEach(() => {
    db.close();
  });

  it("expone cabeceras de seguridad y bloquea rutas protegidas sin credenciales", async () => {
    const { ctx: adminCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/admin/overview"),
      env
    );
    const adminRes = await getAdminOverviewFn(adminCtx);
    expect(adminRes.status).toBe(401);
    expect(adminRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(adminRes.headers.get("X-Frame-Options")).toBe("DENY");

    const { ctx: meCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/account/me"),
      env
    );
    const meRes = await getAccountMe(meCtx);
    expect(meRes.status).toBe(401);

    const { ctx: curCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/currency"),
      env
    );
    const curRes = await getCurrency(curCtx);
    expect(curRes.status).toBe(200);
    const curBody = (await curRes.json()) as { officialInitialEur: number };
    expect(curBody.officialInitialEur).toBe(30.85);
  });

  it("ejecuta POST /api/bookings -> GET /api/bookings/:id -> POST /api/webhooks/throne extremo a extremo", async () => {
    // Enable weekly templates explicitly (default is OFF after migration 0009)
    await db
      .prepare(
        `INSERT INTO host_settings (id, host_timezone, host_location_label, travel_notice, weekly_templates_enabled, updated_at)
         VALUES (1, 'America/Argentina/Buenos_Aires', 'Argentina', '', 1, '2027-01-04T12:00:00.000Z')
         ON CONFLICT(id) DO UPDATE SET weekly_templates_enabled = 1`
      )
      .run();

    // 1. Discover an open slot from /api/availability
    const { ctx: availCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/availability?weekStart=2027-01-04"),
      env
    );
    const availRes = await getAvailability(availCtx);
    expect(availRes.status).toBe(200);
    const availData = (await availRes.json()) as {
      days: Array<{ slots: Array<{ startUtc: string; status: string }> }>;
    };
    const openSlot = availData.days
      .flatMap((d) => d.slots)
      .find((s) => s.status === "libre");
    expect(openSlot).toBeDefined();

    // 2. Reject booking without Turnstile token
    const { ctx: noTsCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
        body: JSON.stringify({
          sessionTypeId: "st_videocall_intro",
          slotStartUtc: openSlot!.startUtc,
        }),
      }),
      env
    );
    const noTsRes = await postBooking(noTsCtx);
    expect(noTsRes.status).toBe(403);

    // 3. Create hold with valid Turnstile token
    const { ctx: bookCtx } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
        body: JSON.stringify({
          sessionTypeId: "st_videocall_intro",
          slotStartUtc: openSlot!.startUtc,
          visitorTimezone: "Europe/Madrid",
          turnstileToken: "test-turnstile-ok-123",
        }),
      }),
      env
    );
    const bookRes = await postBooking(bookCtx);
    expect(bookRes.status).toBe(201);
    const bookJson = (await bookRes.json()) as {
      booking: { id: string; bookingCode: string; statusToken: string };
    };

    // 4. Status endpoint verifies token
    const { ctx: statusCtx } = makeContext(
      new Request(`https://goddess-juli.pages.dev/api/bookings/${bookJson.booking.id}`, {
        headers: { "X-Booking-Token": bookJson.booking.statusToken },
      }),
      env,
      { id: bookJson.booking.id }
    );
    const statusRes = await getBookingStatus(statusCtx);
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as { booking: { status: string; canCreateAccount: boolean } };
    expect(statusJson.booking.status).toBe("held");
    expect(statusJson.booking.canCreateAccount).toBe(false);

    // 5. Signed Throne webhook confirms booking in <10s
    const ts = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify({
      contract_version: "1",
      event_id: "evt-http-e2e-1",
      event_type: "gift_purchased",
      data: {
        message: `Confirmación ${bookJson.booking.bookingCode}`,
        item_name: "Videollamada Test",
        price: 3000,
        currency: "EUR",
      },
    });
    const sig = await throneSigner.sign(ts, rawBody, ".");

    const { ctx: whCtx, pending } = makeContext(
      new Request("https://goddess-juli.pages.dev/api/webhooks/throne", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature-Timestamp": ts,
          "X-Signature-Ed25519": sig,
        },
        body: rawBody,
      }),
      env
    );
    const whRes = await postThroneWebhook(whCtx);
    expect(whRes.status).toBe(200);
    const whJson = (await whRes.json()) as { status: string };
    expect(whJson.status).toBe("confirmed");
    await Promise.all(pending);

    // 6. Status endpoint now unlocks post-payment account creation
    const { ctx: statusAfterCtx } = makeContext(
      new Request(`https://goddess-juli.pages.dev/api/bookings/${bookJson.booking.id}`, {
        headers: { "X-Booking-Token": bookJson.booking.statusToken },
      }),
      env,
      { id: bookJson.booking.id }
    );
    const statusAfterRes = await getBookingStatus(statusAfterCtx);
    const statusAfterJson = (await statusAfterRes.json()) as {
      booking: { status: string; canCreateAccount: boolean };
    };
    expect(statusAfterJson.booking.status).toBe("confirmed");
    expect(statusAfterJson.booking.canCreateAccount).toBe(true);
  });
});
