import { requestPreBookingMagicLink } from "../../../src/server/account";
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
  const rl = await checkRateLimit(context.env.DB, "pre_register", ip, 6, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: {
    email?: string;
    alias?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    turnstileToken?: string;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  const ts = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
  if (!ts.ok) {
    return jsonResponse(
      { error: "Completá la verificación anti-bot para crear tu cuenta.", code: ts.reason },
      403
    );
  }

  if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL) {
    return jsonResponse(
      {
        error:
          "El registro por correo no está habilitado todavía. Podés crear tu cuenta con huella / Face ID.",
      },
      503
    );
  }

  const result = await requestPreBookingMagicLink(context.env.DB, context.env, {
    email: body.email || "",
    alias: body.alias || "",
    telegramHandle: body.telegramHandle,
    timezone: body.timezone,
    limitsNotes: body.limitsNotes,
  });

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.statusCode);
  }

  context.waitUntil(processOutbox(context.env.DB, context.env));
  return jsonResponse({
    ok: true,
    expiresAt: result.expiresAt,
    message:
      "Te enviamos un enlace de acceso de un solo uso. Tener cuenta no otorga acceso a Juli ni prioridad hasta confirmar un pago.",
    ...(result.devMagicToken ? { devMagicToken: result.devMagicToken } : {}),
  });
}
