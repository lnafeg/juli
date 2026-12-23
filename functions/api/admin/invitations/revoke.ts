import { revokeAdminTarget } from "../../../../src/server/admin-auth";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  if (auth.role !== "owner") {
    return jsonResponse({ error: "Solo el propietario puede revocar accesos." }, 403);
  }

  let body: { targetType?: "invitation" | "account"; targetId?: string };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }
  if (
    (body.targetType !== "invitation" && body.targetType !== "account") ||
    !body.targetId
  ) {
    return jsonResponse({ error: "Datos inválidos." }, 400);
  }

  const res = await revokeAdminTarget(context.env.DB, {
    targetType: body.targetType,
    targetId: body.targetId,
    adminEmail: auth.email,
  });
  if (!res.ok) {
    return jsonResponse({ error: res.error }, res.statusCode);
  }
  return jsonResponse({ ok: true });
}
