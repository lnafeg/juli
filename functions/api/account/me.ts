import {
  buildClearSessionCookie,
  deleteUserAccount,
  getAuthenticatedUserId,
  getUserProfile,
  SESSION_COOKIE_NAME,
  updateUserProfile,
} from "../../../src/server/account";
import { getCookieValue, jsonResponse } from "../../../src/server/security";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const token = getCookieValue(context.request, SESSION_COOKIE_NAME);
  const userId = await getAuthenticatedUserId(context.env.DB, token);
  if (!userId) {
    return jsonResponse({ error: "Sesión no iniciada o expirada." }, 401);
  }

  const profile = await getUserProfile(context.env.DB, userId);
  if (!profile) {
    return jsonResponse({ error: "Cuenta no encontrada." }, 404);
  }

  const [bookings, manualPayments] = await Promise.all([
    context.env.DB.prepare(
      `SELECT id, slot_start_utc, slot_end_utc, slot_date_ar, status, expected_item_name, confirmed_at
       FROM bookings
       WHERE user_id = ?
       ORDER BY slot_start_utc DESC
       LIMIT 20`
    )
      .bind(userId)
      .all(),
    context.env.DB.prepare(
      `SELECT id, paid_at, amount_minor, currency, is_credit, note, booking_id
       FROM manual_payments
       WHERE user_id = ?
       ORDER BY paid_at DESC
       LIMIT 20`
    )
      .bind(userId)
      .all()
      .catch(() => ({ results: [] })),
  ]);

  return jsonResponse({
    ok: true,
    profile,
    bookings: bookings.results,
    manualPayments: manualPayments.results,
  });
}

export async function onRequestPatch(context: PagesFunctionContext): Promise<Response> {
  const token = getCookieValue(context.request, SESSION_COOKIE_NAME);
  const userId = await getAuthenticatedUserId(context.env.DB, token);
  if (!userId) {
    return jsonResponse({ error: "Sesión no iniciada o expirada." }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400);
  }

  // Strict DTO allow-list (anti mass-assignment)
  const updated = await updateUserProfile(context.env.DB, userId, {
    alias: body.alias,
    email: body.email,
    telegramHandle: body.telegramHandle,
    timezone: body.timezone,
    limitsNotes: body.limitsNotes,
  });

  if (!updated.ok) {
    return jsonResponse({ error: updated.error }, updated.statusCode);
  }

  return jsonResponse({ ok: true, profile: updated.profile });
}

export async function onRequestDelete(context: PagesFunctionContext): Promise<Response> {
  const token = getCookieValue(context.request, SESSION_COOKIE_NAME);
  const userId = await getAuthenticatedUserId(context.env.DB, token);
  if (!userId) {
    return jsonResponse({ error: "Sesión no iniciada o expirada." }, 401);
  }

  await deleteUserAccount(context.env.DB, userId);
  const isHttps = new URL(context.request.url).protocol === "https:";
  return jsonResponse({ ok: true, deleted: true }, 200, {
    "Set-Cookie": buildClearSessionCookie(isHttps),
  });
}
