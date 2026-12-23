import { setClientInitialPaid } from "../../../../src/server/clients";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPatch(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: { userId?: string; paid?: boolean; note?: string };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await setClientInitialPaid(context.env.DB, {
    userId: body.userId || "",
    paid: Boolean(body.paid),
    note: body.note,
    adminEmail: auth.email,
  });

  if (!res.ok) return jsonResponse({ error: res.error }, res.statusCode);
  return jsonResponse(res, 200);
}
