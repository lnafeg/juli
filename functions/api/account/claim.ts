import { buildSessionCookie } from "../../../src/server/account";
import { consumeClientClaimToken } from "../../../src/server/clients";
import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") || "";
  const result = await consumeClientClaimToken(context.env.DB, token);

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.statusCode);
  }

  return jsonResponse(
    { ok: true, userId: result.userId, expiresAt: result.expiresAt },
    200,
    { "Set-Cookie": buildSessionCookie(result.rawSessionToken, url.protocol === "https:") }
  );
}
