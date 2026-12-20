import { redeemManualCreditToBooking } from "../../../../src/server/clients";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: {
    paymentId?: string;
    sessionTypeId?: string;
    dateLocal?: string;
    startTimeLocal?: string;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await redeemManualCreditToBooking(context.env.DB, {
    paymentId: body.paymentId || "",
    sessionTypeId: body.sessionTypeId || "",
    dateLocal: body.dateLocal || "",
    startTimeLocal: body.startTimeLocal || "",
    adminEmail: auth.email,
  });

  if (!res.ok) return jsonResponse({ error: res.error }, res.statusCode);
  return jsonResponse(res, 200);
}
