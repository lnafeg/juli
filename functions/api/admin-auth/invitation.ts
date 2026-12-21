import { validateAdminAccessCode } from "../../../src/server/admin-bootstrap";
import { jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") || "";
  const result = await validateAdminAccessCode(context.env.DB, context.env, token);
  const googleClientId = context.env.GOOGLE_OAUTH_CLIENT_ID || null;
  const googleEnabled = Boolean(googleClientId);
  const emailVerificationEnabled = Boolean(context.env.RESEND_API_KEY);
  if (!result.valid) {
    return jsonResponse(
      { valid: false, reason: result.reason, googleEnabled, googleClientId, emailVerificationEnabled },
      200
    );
  }
  const canClaimPassword =
    result.kind === "owner_bootstrap" ? true : emailVerificationEnabled;
  return jsonResponse({
    valid: true,
    kind: result.kind,
    label: result.label,
    expiresAt: result.kind === "invitation" ? result.expiresAt : null,
    googleEnabled,
    googleClientId,
    emailVerificationEnabled,
    canClaimPassword,
  });
}
