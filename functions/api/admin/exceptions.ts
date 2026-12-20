import { createDateException, deleteDateException } from "../../../src/server/admin";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: Parameters<typeof createDateException>[1];
  try {
    body = (await context.request.json()) as Parameters<typeof createDateException>[1];
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await createDateException(context.env.DB, body);
  if (!res.ok) return jsonResponse({ error: res.error }, 400);
  return jsonResponse({ ok: true, id: res.id }, 201);
}

export async function onRequestDelete(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  const id = new URL(context.request.url).searchParams.get("id") || "";
  if (!id) return jsonResponse({ error: "Falta id de excepción." }, 400);
  const deleted = await deleteDateException(context.env.DB, id);
  return jsonResponse({ ok: deleted }, deleted ? 200 : 404);
}
