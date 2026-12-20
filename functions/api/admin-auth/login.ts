import {
  buildAdminSessionCookie,
  loginAdmin,
} from "../../../src/server/admin-auth";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  verifyTurnstileToken,
} from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "admin_login", ip, 20, 600);
  if (!rl.allowed) {
    return jsonResponse({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  }

  let body: {
    mode?: "google" | "password";
    email?: string;
    password?: string;
    idToken?: string;
    turnstileToken?: string;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const ts = await verifyTurnstileToken(body.turnstileToken, ip, context.env);
  if (!ts.ok) {
    return jsonResponse(
      { error: "Completá la verificación de seguridad para entrar.", code: ts.reason },
      403
    );
  }

  const res = await loginAdmin(context.env.DB, context.env, {
    mode: body.mode === "google" ? "google" : "password",
    email: body.email,
    password: body.password,
    idToken: body.idToken,
  });
  if (!res.ok) return jsonResponse({ error: res.error }, res.status);

  const response = jsonResponse({ ok: true, email: res.email });
  response.headers.set(
    "Set-Cookie",
    buildAdminSessionCookie(res.sessionToken, context.request.url)
  );
  return response;
}
