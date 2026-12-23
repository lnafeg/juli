import { processOutbox } from "../../../../src/server/outbox";
import { jsonResponse, verifyCloudflareAccessAdmin } from "../../../../src/server/security";
import type { PagesFunctionContext } from "../../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const auth = await verifyCloudflareAccessAdmin(context.request, context.env);
  if (!auth.authorized) {
    return jsonResponse({ error: "No autorizado.", reason: auth.reason }, 401);
  }

  // Force retry window to now for failed/pending notifications requested manually by admin
  const nowIso = new Date().toISOString();
  await context.env.DB.prepare(
    `UPDATE notification_outbox
     SET status = 'pending', next_retry_at = ?, attempts = CASE WHEN attempts >= max_attempts THEN max_attempts - 1 ELSE attempts END
     WHERE status IN ('pending', 'failed')`
  )
    .bind(nowIso)
    .run();

  const summary = await processOutbox(context.env.DB, context.env, fetch, nowIso, 25);
  return jsonResponse({ ok: true, summary }, 200);
}
