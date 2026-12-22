"use client";

import React, { useMemo, useState } from "react";
import { formatFriendlyTimezone } from "@/lib/timezone-label";

const CURATED_TIMEZONES = [
  "America/Argentina/Buenos_Aires",
  "Europe/Madrid",
  "America/New_York",
  "America/Mexico_City",
  "America/Montevideo",
  "America/Santiago",
  "America/Bogota",
  "America/Lima",
  "America/Sao_Paulo",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Europe/Rome",
  "UTC",
];

const OTHER_SENTINEL = "__other__";

interface TimezoneSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
  ariaLabel?: string;
}

export function TimezoneSelect({
  value,
  onChange,
  id,
  className,
  ariaLabel,
}: TimezoneSelectProps) {
  const isCurated = CURATED_TIMEZONES.includes(value);
  const [customMode, setCustomMode] = useState(!isCurated && Boolean(value));
  const [query, setQuery] = useState("");

  const allExtraZones = useMemo(() => {
    let supported: string[] = [];
    try {
      const list = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
        .supportedValuesOf?.("timeZone");
      if (Array.isArray(list)) supported = list;
    } catch {
      supported = [];
    }
    const curatedSet = new Set(CURATED_TIMEZONES);
    const seenLabels = new Set<string>();
    const deduped: Array<{ tz: string; label: string }> = [];
    for (const tz of supported) {
      if (curatedSet.has(tz)) continue;
      const label = formatFriendlyTimezone(tz);
      if (seenLabels.has(label.toLowerCase())) continue;
      seenLabels.add(label.toLowerCase());
      deduped.push({ tz, label });
    }
    deduped.sort((a, b) => a.label.localeCompare(b.label, "es"));
    return deduped;
  }, []);

  const filteredExtra = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allExtraZones.slice(0, 40);
    return allExtraZones
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) || item.tz.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [allExtraZones, query]);

  const selectValue = customMode || (!isCurated && Boolean(value)) ? OTHER_SENTINEL : value;

  return (
    <div className="space-y-2">
      <select
        id={id}
        aria-label={ariaLabel}
        value={selectValue}
        onChange={(e) => {
          const next = e.target.value;
          if (next === OTHER_SENTINEL) {
            setCustomMode(true);
          } else {
            setCustomMode(false);
            setQuery("");
            onChange(next);
          }
        }}
        className={
          className ||
          "mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
        }
      >
        {CURATED_TIMEZONES.map((tz) => (
          <option key={tz} value={tz}>
            {formatFriendlyTimezone(tz)}
          </option>
        ))}
        <option value={OTHER_SENTINEL}>Otra ciudad…</option>
      </select>

      {(customMode || !isCurated) && (
        <div className="space-y-1.5 border-l border-gold/40 pl-3">
          <label className="block text-xs text-mist">
            Buscá tu ciudad o país
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej. Lisboa, Tokio, Bogotá…"
              className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/60"
            />
          </label>
          <select
            aria-label="Elegir ciudad encontrada"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              if (CURATED_TIMEZONES.includes(e.target.value)) {
                setCustomMode(false);
              }
            }}
            className="w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
          >
            {!isCurated && !filteredExtra.some((z) => z.tz === value) && value && (
              <option value={value}>{formatFriendlyTimezone(value)}</option>
            )}
            {filteredExtra.map((item) => (
              <option key={item.tz} value={item.tz}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
