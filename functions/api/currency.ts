import { getExchangeRates } from "../../src/server/currency";
import { jsonResponse } from "../../src/server/security";
import type { PagesFunctionContext } from "../_types";

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const rates = await getExchangeRates(context.env);
  return jsonResponse(rates, 200, {
    "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
  });
}
