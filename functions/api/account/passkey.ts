import { buildSessionCookie } from "../../../src/server/account";
import {
  completePasskeyLogin,
  completePasskeyRegistration,
  startPasskeyLogin,
  startPasskeyRegistration,
  startPreBookingPasskeyRegistration,
} from "../../../src/server/passkey";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  verifyTurnstileToken,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "passkey", ip, 10, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: {
    action?:
      | "register-options"
      | "pre-register-options"
      | "register-verify"
      | "login-options"
      | "login-verify";
    bookingId?: string;
    statusToken?: string;
    alias?: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    turnstileToken?: string;
    challenge?: string;
    credentialId?: string;
    publicKeyJwk?: JsonWebKey;
    clientDataJSON?: string;
    authenticatorData?: string;
    signature?: string;
    transports?: string[];
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  const url = new URL(context.request.url);

  if (body.action === "register-options") {
    const started = await startPasskeyRegistration(context.env.DB, {
      bookingId: body.bookingId || "",
      statusToken: body.statusToken || "",
      alias: body.alias || "",
      email: body.email,
      telegramHandle: body.telegramHandle,
      timezone: body.timezone,
      limitsNotes: body.limitsNotes,
    });
    if (!started.ok) return jsonResponse({ error: started.error }, started.statusCode);
    return jsonResponse({
      ok: true,
      challenge: started.challenge,
      userHandle: started.userHandle,
      rpId: url.hostname,
      rpName: "Goddess Juli",
      expiresAt: started.expiresAt,
    });
  }

  if (body.action === "pre-register-options") {
    const ts = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
    if (!ts.ok) {
      return jsonResponse(
        { error: "Completá la verificación de seguridad antes de activar huella / Face ID.", code: ts.reason },
        403
      );
    }
    const started = await startPreBookingPasskeyRegistration(context.env.DB, {
      alias: body.alias || "",
      email: body.email,
      telegramHandle: body.telegramHandle,
      timezone: body.timezone,
      limitsNotes: body.limitsNotes,
    });
    if (!started.ok) return jsonResponse({ error: started.error }, started.statusCode);
    return jsonResponse({
      ok: true,
      challenge: started.challenge,
      userHandle: started.userHandle,
      rpId: url.hostname,
      rpName: "Goddess Juli",
      expiresAt: started.expiresAt,
    });
  }

  if (body.action === "register-verify") {
    const completed = await completePasskeyRegistration(context.env.DB, {
      challenge: body.challenge || "",
      credentialId: body.credentialId || "",
      publicKeyJwk: body.publicKeyJwk || {},
      clientDataJSON: body.clientDataJSON || "",
      expectedOrigin: url.origin,
      transports: body.transports,
    });
    if (!completed.ok) return jsonResponse({ error: completed.error }, completed.statusCode);
    return jsonResponse(
      { ok: true, userId: completed.userId, expiresAt: completed.expiresAt },
      200,
      { "Set-Cookie": buildSessionCookie(completed.rawSessionToken, url.protocol === "https:") }
    );
  }

  if (body.action === "login-options") {
    const started = await startPasskeyLogin(context.env.DB);
    return jsonResponse({ ok: true, challenge: started.challenge, rpId: url.hostname });
  }

  if (body.action === "login-verify") {
    const completed = await completePasskeyLogin(context.env.DB, {
      challenge: body.challenge || "",
      credentialId: body.credentialId || "",
      clientDataJSON: body.clientDataJSON || "",
      authenticatorData: body.authenticatorData || "",
      signature: body.signature || "",
      expectedOrigin: url.origin,
    });
    if (!completed.ok) return jsonResponse({ error: completed.error }, completed.statusCode);
    return jsonResponse(
      { ok: true, userId: completed.userId, expiresAt: completed.expiresAt },
      200,
      { "Set-Cookie": buildSessionCookie(completed.rawSessionToken, url.protocol === "https:") }
    );
  }

  return jsonResponse({ error: "Acción de acceso inválida." }, 400);
}
