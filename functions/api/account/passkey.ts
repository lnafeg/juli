import { buildSessionCookie } from "../../../src/server/account";
import {
  completePasskeyRegistration,
  startPasskeyRegistration,
} from "../../../src/server/passkey";
import { checkRateLimit, getClientIp, jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "passkey", ip, 10, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: {
    action?: "register-options" | "register-verify";
    bookingId?: string;
    statusToken?: string;
    alias?: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    challenge?: string;
    credentialId?: string;
    publicKeyJwk?: JsonWebKey;
    clientDataJSON?: string;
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

    if (!started.ok) {
      return jsonResponse({ error: started.error }, started.statusCode);
    }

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

    if (!completed.ok) {
      return jsonResponse({ error: completed.error }, completed.statusCode);
    }

    return jsonResponse(
      { ok: true, userId: completed.userId, expiresAt: completed.expiresAt },
      200,
      { "Set-Cookie": buildSessionCookie(completed.rawSessionToken, url.protocol === "https:") }
    );
  }

  return jsonResponse({ error: "Acción passkey inválida." }, 400);
}
