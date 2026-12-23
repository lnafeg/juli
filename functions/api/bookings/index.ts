import { getAuthenticatedUserId, SESSION_COOKIE_NAME } from "../../../src/server/account";
import { createBookingHold, DEFAULT_HOLD_MINUTES } from "../../../src/server/bookings";
import {
  checkRateLimit,
  getClientIp,
  getCookieValue,
  jsonResponse,
  verifyTurnstileToken,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);

  const rl = await checkRateLimit(context.env.DB, "booking_hold", ip, 8, 600);
  if (!rl.allowed) {
    return jsonResponse(
      { error: "Demasiados intentos de reserva. Esperá unos minutos antes de reintentar." },
      429
    );
  }

  let body: {
    sessionTypeId?: string;
    slotStartUtc?: string;
    visitorTimezone?: string;
    turnstileToken?: string;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  const turnstile = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
  if (!turnstile.ok) {
    return jsonResponse(
      {
        error: "Completá la verificación anti-bot antes de apartar la franja.",
        code: turnstile.reason,
      },
      403
    );
  }

  const holdMinutes =
    Number.parseInt(context.env.BOOKING_HOLD_MINUTES || String(DEFAULT_HOLD_MINUTES), 10) ||
    DEFAULT_HOLD_MINUTES;

  const sessionToken = getCookieValue(context.request, SESSION_COOKIE_NAME);
  const userId = sessionToken
    ? await getAuthenticatedUserId(context.env.DB, sessionToken)
    : null;

  const result = await createBookingHold(context.env.DB, {
    sessionTypeId: body.sessionTypeId || "",
    slotStartUtc: body.slotStartUtc || "",
    visitorTimezone: body.visitorTimezone,
    userId,
    holdMinutes,
  });

  if (!result.ok) {
    return jsonResponse(
      { error: result.error, ...(result.code ? { code: result.code } : {}) },
      result.statusCode
    );
  }

  return jsonResponse({ ok: true, booking: result.booking }, 201);
}
