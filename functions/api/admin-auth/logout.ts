import {
  ADMIN_SESSION_COOKIE_NAME,
  clearAdminSessionCookie,
  revokeAdminSessionByToken,
} from "../../../src/server/admin-auth";
import { getCookieValue, jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const token = getCookieValue(context.request, ADMIN_SESSION_COOKIE_NAME);
  await revokeAdminSessionByToken(context.env.DB, token);
  const response = jsonResponse({ ok: true });
  response.headers.set("Set-Cookie", clearAdminSessionCookie(context.request.url));
  return response;
}
