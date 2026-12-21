import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const emailEnabled = Boolean(
    context.env.RESEND_API_KEY && context.env.RESEND_FROM_EMAIL
  );
  return jsonResponse({
    ok: true,
    emailEnabled,
    passkeyEnabled: true,
  });
}
