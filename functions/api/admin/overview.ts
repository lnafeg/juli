import { getAdminOverview } from "../../../src/server/admin";
import { listManualClientsAndAudit } from "../../../src/server/clients";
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

  const [overview, manualData] = await Promise.all([
    getAdminOverview(context.env.DB, context.env),
    listManualClientsAndAudit(context.env.DB).catch(() => ({
      clients: [],
      manualPayments: [],
      auditLog: [],
    })),
  ]);
  return jsonResponse({ ok: true, adminEmail: auth.email, adminRole: auth.role, ...overview, ...manualData });
}
