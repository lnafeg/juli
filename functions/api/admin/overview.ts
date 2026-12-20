import { getAdminOverview } from "../../../src/server/admin";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse(
      { error: "Acceso restringido al panel de administración.", reason: auth.reason },
      401
    );
  }

  const overview = await getAdminOverview(context.env.DB);
  return jsonResponse({ ok: true, adminEmail: auth.email, ...overview });
}
