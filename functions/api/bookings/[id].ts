import { getBookingPublicStatus } from "../../../src/server/bookings";
import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const bookingId = context.params.id;
  if (!bookingId) {
    return jsonResponse({ error: "ID de reserva faltante." }, 400);
  }

  const url = new URL(context.request.url);
  const statusToken =
    context.request.headers.get("X-Booking-Token") || url.searchParams.get("token");

  const result = await getBookingPublicStatus(context.env.DB, {
    bookingId,
    statusToken,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.statusCode);
  }

  return jsonResponse({ ok: true, booking: result.booking }, 200);
}
