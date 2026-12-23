import { runSafeAutomationTest } from "../../../../src/server/setup-status";
import {
  checkRateLimit,
  getClientIp,
  jsonResponse,
  verifyCloudflareAccessAdmin,
} from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  const ip = getClientIp(context.request);
  const rl = await checkRateLimit(context.env.DB, "admin_automation_test", `${auth.email}:${ip}`, 5, 600);
  if (!rl.allowed) {
    return jsonResponse(
      { ok: false, error: "Demasiadas pruebas seguidas. Esperá unos minutos antes de reintentar." },
      429
    );
  }

  let body: { channel?: string };
  try {
    body = (await context.request.json()) as { channel?: string };
  } catch {
    return jsonResponse({ ok: false, error: "Solicitud inválida." }, 400);
  }

  if (body.channel !== "telegram" && body.channel !== "email") {
    return jsonResponse(
      { ok: false, error: "Solo se puede probar Telegram o correo desde este botón." },
      400
    );
  }

  const adminEmail = auth.email?.trim() || "";
  if (body.channel === "email" && !adminEmail) {
    return jsonResponse(
      { ok: false, error: "Tu sesión actual no tiene un correo asociado para recibir la prueba." },
      400
    );
  }

  const result = await runSafeAutomationTest(context.env.DB, context.env, {
    channel: body.channel,
    adminEmail: adminEmail || "admin",
  });

  if (!result.ok) {
    return jsonResponse(
      { ok: false, error: result.error, code: result.errorCode },
      result.statusCode
    );
  }

  return jsonResponse({
    ok: true,
    channel: result.channel,
    testedAt: result.testedAt,
    message: result.message,
  });
}
