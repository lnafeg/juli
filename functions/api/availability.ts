import { getWeeklyAvailability } from "../../src/server/bookings";
import { jsonResponse } from "../../src/server/security";
import type { PagesFunctionContext } from "../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const weekStartAr = url.searchParams.get("weekStart") ?? undefined;
  const sessionTypeId = url.searchParams.get("sessionTypeId") ?? undefined;

  try {
    const availability = await getWeeklyAvailability(context.env.DB, {
      weekStartAr,
      sessionTypeId,
    });
    return jsonResponse(availability, 200);
  } catch {
    return jsonResponse({ error: "No se pudo cargar la disponibilidad." }, 500);
  }
}
