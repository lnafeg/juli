import { requestReturningLoginMagicLink } from "../../../src/server/account";
import { processOutbox } from "../../../src/server/outbox";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  verifyTurnstileToken,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "account_login", ip, 6, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos de acceso. Esperá unos minutos." }, 429);
  }

  let body: { email?: string; turnstileToken?: string };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  const ts = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
  if (!ts.ok) {
    return jsonResponse(
      { error: "Completá la verificación de seguridad para iniciar sesión.", code: ts.reason },
      403
    );
  }

  if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL) {
    return jsonResponse(
      {
        error:
          "El acceso por correo no está habilitado todavía. Usá huella / Face ID para entrar.",
      },
      503
    );
  }

  const result = await requestReturningLoginMagicLink(context.env.DB, context.env, {
    email: body.email || "",
  });

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.statusCode);
  }

  context.waitUntil(processOutbox(context.env.DB, context.env));
  return jsonResponse({
    ok: true,
    message:
      "Si ese email tiene una cuenta registrada, te enviamos un enlace de acceso de un solo uso (válido por 15 minutos).",
    ...(result.devMagicToken ? { devMagicToken: result.devMagicToken } : {}),
  });
}
