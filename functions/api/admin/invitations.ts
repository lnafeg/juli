import {
  createAdminInvitation,
  listAdminInvitationsAndAccounts,
} from "../../../src/server/admin-auth";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  if (auth.role !== "owner") {
    return jsonResponse({ error: "Solo el propietario puede gestionar invitaciones." }, 403);
  }
  const data = await listAdminInvitationsAndAccounts(context.env.DB);
  return jsonResponse({ ok: true, currentRole: auth.role, currentAdminEmail: auth.email, ...data });
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  if (auth.role !== "owner") {
    return jsonResponse({ error: "Solo el propietario puede generar invitaciones." }, 403);
  }

  let body: { label?: string };
  try {
    body = (await context.request.json()) as { label?: string };
  } catch {
    body = {};
  }

  const res = await createAdminInvitation(context.env.DB, context.env, {
    label: body.label,
    createdByEmail: auth.email,
  });
  return jsonResponse(res, 201);
}
