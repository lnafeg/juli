import {
  createManualClientWithPayment,
  listManualClientsAndAudit,
} from "../../../src/server/clients";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }
  const data = await listManualClientsAndAudit(context.env.DB);
  return jsonResponse({ ok: true, ...data });
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized || !auth.email) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  let body: {
    alias?: string;
    email?: string;
    telegramHandle?: string;
    timezone?: string;
    limitsNotes?: string;
    paidAt?: string;
    amountMinor?: number;
    currency?: string;
    paymentOrigin?: string;
    mode?: "credit" | "appointment";
    initialPaid?: boolean;
    note?: string;
    appointment?: {
      sessionTypeId: string;
      dateLocal: string;
      startTimeLocal: string;
      timezone?: string;
    };
  };
  try {
    body = (await context.request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const res = await createManualClientWithPayment(context.env.DB, context.env, {
    alias: body.alias || "",
    email: body.email,
    telegramHandle: body.telegramHandle,
    timezone: body.timezone,
    limitsNotes: body.limitsNotes,
    paidAt: body.paidAt || "",
    amountMinor: Number(body.amountMinor ?? 0),
    currency: body.currency || "EUR",
    paymentOrigin: body.paymentOrigin,
    mode: body.mode === "appointment" ? "appointment" : "credit",
    initialPaid: Boolean(body.initialPaid),
    note: body.note,
    appointment: body.appointment,
    adminEmail: auth.email,
  });

  if (!res.ok) return jsonResponse({ error: res.error }, 400);
  return jsonResponse(res, 201);
}
