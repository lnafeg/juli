"use client";

import { useEffect, useState } from "react";
import {
  FALLBACK_EUR_RATES,
  OFFICIAL_INITIAL_TRIBUTE_EUR,
  type CurrencyRatesDTO,
} from "@/server/currency";

const LOCALE_CURRENCY_MAP: Record<string, string> = {
  AR: "ARS",
  US: "USD",
  GB: "GBP",
  UK: "GBP",
  MX: "MXN",
  CL: "CLP",
  CO: "COP",
  BR: "BRL",
  UY: "UYU",
  CA: "CAD",
  AU: "AUD",
  CH: "CHF",
  ES: "EUR",
  FR: "EUR",
  DE: "EUR",
  IT: "EUR",
  PT: "EUR",
};

const TZ_CURRENCY_PREFIXES: Array<[string, string]> = [
  ["America/Argentina", "ARS"],
  ["America/Buenos_Aires", "ARS"],
  ["America/Montevideo", "UYU"],
  ["America/Mexico", "MXN"],
  ["America/Santiago", "CLP"],
  ["America/Bogota", "COP"],
  ["America/Sao_Paulo", "BRL"],
  ["America/Toronto", "CAD"],
  ["America/Vancouver", "CAD"],
  ["America/New_York", "USD"],
  ["America/Chicago", "USD"],
  ["America/Denver", "USD"],
  ["America/Los_Angeles", "USD"],
  ["Europe/London", "GBP"],
  ["Europe/Zurich", "CHF"],
  ["Australia/", "AUD"],
];

export const SUPPORTED_DISPLAY_CURRENCIES = [
  "EUR",
  "USD",
  "ARS",
  "GBP",
  "MXN",
  "CLP",
  "COP",
  "BRL",
  "UYU",
  "CAD",
  "AUD",
  "CHF",
] as const;

export function detectBrowserCurrency(): string {
  if (typeof window === "undefined") return "EUR";

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    for (const [prefix, curr] of TZ_CURRENCY_PREFIXES) {
      if (tz.startsWith(prefix)) return curr;
    }

    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of langs) {
      if (!lang) continue;
      const region = lang.split("-")[1]?.toUpperCase();
      if (region && LOCALE_CURRENCY_MAP[region]) {
        return LOCALE_CURRENCY_MAP[region];
      }
    }
  } catch {
    // Fallback safely to EUR
  }
  return "EUR";
}

export function formatConvertedEstimate(
  amountEur: number,
  currency: string,
  rates: Record<string, number>
): string | null {
  const code = currency.toUpperCase();
  if (code === "EUR") return null;
  const rate = rates[code];
  if (!rate || !Number.isFinite(rate)) return null;

  const converted = amountEur * rate;
  const noDecimals = converted >= 100 || code === "ARS" || code === "CLP" || code === "COP";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      maximumFractionDigits: noDecimals ? 0 : 2,
    }).format(converted);
  } catch {
    return `${Math.round(converted)} ${code}`;
  }
}

export function useTributeCurrency(amountEur = OFFICIAL_INITIAL_TRIBUTE_EUR) {
  const [currency, setCurrency] = useState<string>("EUR");
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_EUR_RATES);
  const [source, setSource] = useState<"live" | "fallback">("fallback");

  useEffect(() => {
    setCurrency(detectBrowserCurrency());

    let cancelled = false;
    fetch("/api/currency", { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CurrencyRatesDTO | null) => {
        if (!cancelled && data?.rates) {
          setRates(data.rates);
          setSource(data.source);
        }
      })
      .catch(() => {
        // Silently keep fallback rates; never block UI
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const estimate = formatConvertedEstimate(amountEur, currency, rates);

  return {
    officialEur: amountEur,
    currency,
    setCurrency,
    estimate,
    source,
    rates,
  };
}
