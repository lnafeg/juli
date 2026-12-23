import {
  buildSessionCookie,
  consumeMagicLink,
  requestPostPaymentMagicLink,
} from "../../../src/server/account";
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
  const rl = await checkRateLimit(context.env.DB, "magic_link", ip, 5, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiadas solicitudes de acceso. Esperá unos minutos." }, 429);
  }

  let body: {
    bookingId?: string;
    statusToken?: string;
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
      { error: "Completá la verificación de seguridad para activar tu acceso.", code: ts.reason },
      403
    );
  }

  if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL) {
    return jsonResponse(
      {
        error:
          "El envío de enlaces por correo no está habilitado todavía. Activá tu acceso con huella / Face ID.",
      },
      503
    );
  }

  const result = await requestPostPaymentMagicLink(context.env.DB, context.env, {
    bookingId: body.bookingId || "",
    statusToken: body.statusToken || "",
    email: body.email || "",
    alias: body.alias,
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
    ...(result.devMagicToken ? { devMagicToken: result.devMagicToken } : {}),
  });
}

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const token = url.searchParams.get("token") || "";
  const result = await consumeMagicLink(context.env.DB, token);

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.statusCode);
  }

  const isHttps = url.protocol === "https:";
  return jsonResponse(
    { ok: true, userId: result.userId, expiresAt: result.expiresAt },
    200,
    { "Set-Cookie": buildSessionCookie(result.rawSessionToken, isHttps) }
  );
}
