import { generateClientClaimLink } from "../../../../src/server/clients";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: { userId?: string };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  if (!body.userId) return jsonResponse({ error: "Falta userId." }, 400);
  const exists = await context.env.DB.prepare("SELECT id FROM users WHERE id = ?")
    .bind(body.userId)
    .first<{ id: string }>();
  if (!exists) return jsonResponse({ error: "Cliente no encontrado." }, 404);

  const claim = await generateClientClaimLink(context.env.DB, context.env, {
    userId: body.userId,
    adminEmail: auth.email,
  });
  return jsonResponse({ ok: true, ...claim }, 201);
}
