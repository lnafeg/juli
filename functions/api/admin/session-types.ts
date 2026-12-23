import { deleteSessionType, upsertSessionType } from "../../../src/server/admin";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

async function handleUpsert(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: Parameters<typeof upsertSessionType>[1];
  try {
    body = (await context.request.json()) as Parameters<typeof upsertSessionType>[1];
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await upsertSessionType(context.env.DB, body);
  if (!res.ok) {
    return jsonResponse({ error: res.error }, 400);
  }
  return jsonResponse({ ok: true, id: res.id }, 200);
}

export const onRequestPost = handleUpsert;
export const onRequestPatch = handleUpsert;

export async function onRequestDelete(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  const url = new URL(context.request.url);
  const id = url.searchParams.get("id") || "";
  const res = await deleteSessionType(context.env.DB, id);
  if (!res.ok) {
    return jsonResponse({ error: res.error }, res.statusCode);
  }
  return jsonResponse({ ok: true, id: res.id }, 200);
}
