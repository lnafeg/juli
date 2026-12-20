import {
  buildClearSessionCookie,
  SESSION_COOKIE_NAME,
} from "../../../src/server/account";
import { sha256Hex } from "../../../src/server/crypto";
import { getCookieValue, jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const token = getCookieValue(context.request, SESSION_COOKIE_NAME);
  if (token) {
    const hash = await sha256Hex(token);
    await context.env.DB.prepare("DELETE FROM user_sessions WHERE session_hash = ?")
      .bind(hash)
      .run();
  }
  const isHttps = new URL(context.request.url).protocol === "https:";
  return jsonResponse({ ok: true }, 200, {
    "Set-Cookie": buildClearSessionCookie(isHttps),
  });
}
