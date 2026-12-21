import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const googleClientId = context.env.GOOGLE_OAUTH_CLIENT_ID || null;
  return jsonResponse({
    ok: true,
    googleEnabled: Boolean(googleClientId),
    googleClientId,
  });
}
