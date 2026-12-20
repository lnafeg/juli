import {
  buildAdminSessionCookie,
  verifyAdminEmailToken,
} from "../../../src/server/admin-auth";
import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  let body: { token?: string };
  try {
    body = (await context.request.json()) as { token?: string };
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await verifyAdminEmailToken(context.env.DB, body.token || "");
  if (!res.ok) return jsonResponse({ error: res.error }, 400);

  const response = jsonResponse({ ok: true, email: res.email });
  response.headers.set(
    "Set-Cookie",
    buildAdminSessionCookie(res.sessionToken, context.request.url)
  );
  return response;
}
