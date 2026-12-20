import { inspectAdminInvitation } from "../../../src/server/admin-auth";
import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") || "";
  const result = await inspectAdminInvitation(context.env.DB, token);
  const googleEnabled = Boolean(context.env.GOOGLE_OAUTH_CLIENT_ID);
  if (!result.valid) {
    return jsonResponse({ valid: false, reason: result.reason, googleEnabled }, 200);
  }
  return jsonResponse({
    valid: true,
    label: result.label,
    expiresAt: result.expiresAt,
    googleEnabled,
  });
}
