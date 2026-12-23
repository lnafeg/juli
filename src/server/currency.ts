import type { AppEnv } from "./types";

export const OFFICIAL_INITIAL_TRIBUTE_EUR = 30.85;

// Static fallback rates relative to 1 EUR (orientative only, never blocks UI or booking)
export const FALLBACK_EUR_RATES: Record<string, number> = {
  EUR: 1,
  USD: 1.08,
  ARS: 1180,
  GBP: 0.85,
  MXN: 21.5,
  CLP: 1050,
  COP: 4650,
  BRL: 6.3,
  UYU: 46.5,
  CAD: 1.52,
  AUD: 1.68,
  CHF: 0.94,
};

export interface CurrencyRatesDTO {
  base: "EUR";
  officialInitialEur: number;
  rates: Record<string, number>;
  source: "live" | "fallback";
  updatedAt: string;
  disclaimer: string;
}

const DEFAULT_DISCLAIMER =
  "Conversión orientativa según tipo de cambio de referencia. El importe oficial del artículo In1tial es 30,85 € y el cobro efectivo es el que procesa Throne.";

export async function getExchangeRates(
  env: Partial<AppEnv>,
  fetchImpl: typeof fetch = fetch
): Promise<CurrencyRatesDTO> {
  const apiUrl = env.EXCHANGE_RATE_API_URL || "https://api.frankfurter.app/latest?from=EUR";

  try {
    const res = await fetchImpl(apiUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      throw new Error(`FX HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      rates?: Record<string, number>;
      date?: string;
    };

    if (!data.rates || typeof data.rates !== "object") {
      throw new Error("Invalid FX payload");
    }

    // Merge live ECB/Frankfurter rates with fallback currencies (e.g. ARS, UYU, COP, CLP)
    const merged: Record<string, number> = { ...FALLBACK_EUR_RATES, EUR: 1 };
    for (const [code, rate] of Object.entries(data.rates)) {
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
        merged[code.toUpperCase()] = rate;
      }
    }

    return {
      base: "EUR",
      officialInitialEur: OFFICIAL_INITIAL_TRIBUTE_EUR,
      rates: merged,
      source: "live",
      updatedAt: data.date ? `${data.date}T00:00:00.000Z` : new Date().toISOString(),
      disclaimer: DEFAULT_DISCLAIMER,
    };
  } catch {
    return {
      base: "EUR",
      officialInitialEur: OFFICIAL_INITIAL_TRIBUTE_EUR,
      rates: { ...FALLBACK_EUR_RATES },
      source: "fallback",
      updatedAt: new Date().toISOString(),
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }
}
