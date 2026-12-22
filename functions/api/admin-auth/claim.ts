import {
  buildAdminSessionCookie,
  claimAdminInvitation,
} from "../../../src/server/admin-auth";
import {
  claimOwnerBootstrap,
  isValidOwnerBootstrapSecret,
} from "../../../src/server/admin-bootstrap";
import { processOutbox } from "../../../src/server/outbox";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "admin_claim", ip, 15, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: {
    token?: string;
    mode?: "google" | "password";
    idToken?: string;
    email?: string;
    password?: string;
    displayName?: string;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const mode = body.mode === "google" ? "google" : "password";
  const rawToken = body.token || "";
  const isBootstrap = isValidOwnerBootstrapSecret(rawToken, context.env);

  if (!isBootstrap && mode === "password" && !context.env.RESEND_API_KEY) {
    return jsonResponse(
      {
        error:
          "El alta por correo requiere verificación de correo activa. Usá Google o pedí al propietario activar el remitente de correo.",
      },
      503
    );
  }

  const res = isBootstrap
    ? await claimOwnerBootstrap(context.env.DB, context.env, {
        secret: rawToken,
        mode,
        idToken: body.idToken,
        email: body.email,
        password: body.password,
        displayName: body.displayName,
      })
    : await claimAdminInvitation(context.env.DB, context.env, {
        token: rawToken,
        mode,
        idToken: body.idToken,
        email: body.email,
        password: body.password,
        displayName: body.displayName,
      });

  if (!res.ok) {
    return jsonResponse({ error: res.error }, res.status);
  }

  context.waitUntil(processOutbox(context.env.DB, context.env));

  const response = jsonResponse({
    ok: true,
    email: res.email,
    emailVerified: res.emailVerified,
  });
  if (res.sessionToken) {
    response.headers.set(
      "Set-Cookie",
      buildAdminSessionCookie(res.sessionToken, context.request.url)
    );
  }
  return response;
}
