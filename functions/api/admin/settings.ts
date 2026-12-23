import { updateHostSettings } from "../../../src/server/admin";
import { readHostSettings } from "../../../src/server/bookings";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  const settings = await readHostSettings(context.env.DB);
  return jsonResponse({ ok: true, settings });
}

export async function onRequestPatch(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: {
    hostTimezone?: string;
    hostLocationLabel?: string;
    travelNotice?: string;
    weeklyTemplatesEnabled?: boolean;
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await updateHostSettings(context.env.DB, {
    hostTimezone: body.hostTimezone,
    hostLocationLabel: body.hostLocationLabel,
    travelNotice: body.travelNotice,
    weeklyTemplatesEnabled:
      typeof body.weeklyTemplatesEnabled === "boolean" ? body.weeklyTemplatesEnabled : undefined,
  });
  if (!res.ok) return jsonResponse({ error: res.error }, 400);
  return jsonResponse({ ok: true, settings: res.settings });
}
