import { updateBookingStatusByAdmin } from "../../../../src/server/admin";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPatch(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  const bookingId = context.params.id;
  if (!bookingId) return jsonResponse({ error: "Falta id de reserva." }, 400);

  let body: { action?: string };
  try {
    body = (await context.request.json()) as { action?: string };
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await updateBookingStatusByAdmin(context.env.DB, bookingId, body.action || "");
  if (!res.ok) return jsonResponse({ error: res.error }, res.statusCode);
  return jsonResponse({ ok: true, status: res.status }, 200);
}
