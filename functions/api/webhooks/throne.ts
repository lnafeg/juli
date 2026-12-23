import { processOutbox } from "../../../src/server/outbox";
import { jsonResponse } from "../../../src/server/security";
import { processThroneWebhook } from "../../../src/server/throne-webhook";
import type { PagesFunctionContext } from "../../_types";

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  // Read raw unparsed text FIRST so Ed25519 signature verification uses exact bytes
  const rawBody = await context.request.text();
  const signatureHex = context.request.headers.get("X-Signature-Ed25519");
  const timestampHeader = context.request.headers.get("X-Signature-Timestamp");

  const result = await processThroneWebhook(context.env.DB, context.env, {
    rawBody,
    signatureHex,
    timestampHeader,
  });

  // Dispatch outbox notifications asynchronously so webhook responds 2xx well under 10s
  if (result.statusCode >= 200 && result.statusCode < 300) {
    context.waitUntil(processOutbox(context.env.DB, context.env));
  }

  return jsonResponse(result.body, result.statusCode);
}
