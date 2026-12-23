import { validateAdminAccessCode } from "../../../src/server/admin-bootstrap";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  verifyTurnstileToken,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "admin_code_validate", ip, 10, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: { code?: string; turnstileToken?: string };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const ts = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
  if (!ts.ok) {
    return jsonResponse(
      { error: "No pudimos validar la verificación de seguridad. Intentá de nuevo." },
      400
    );
  }

  const res = await validateAdminAccessCode(context.env.DB, context.env, body.code || "");
  if (!res.valid) {
    return jsonResponse(
      { error: "Código inválido, caducado o ya utilizado." },
      400
    );
  }

  return jsonResponse({
    ok: true,
    kind: res.kind,
    label: res.label,
    expiresAt: res.kind === "invitation" ? res.expiresAt : null,
    googleEnabled: Boolean(context.env.GOOGLE_OAUTH_CLIENT_ID),
  });
}
