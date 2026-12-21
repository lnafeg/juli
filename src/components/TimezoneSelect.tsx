"use client";

import React, { useMemo } from "react";
import { formatFriendlyTimezone } from "@/lib/timezone-label";

const COMMON_TIMEZONES = [
  "America/Argentina/Buenos_Aires",
  "America/Montevideo",
  "America/Santiago",
  "America/Bogota",
  "America/Lima",
  "America/Mexico_City",
  "America/Sao_Paulo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "Europe/Madrid",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Rome",
  "Europe/Zurich",
  "Australia/Sydney",
  "UTC",
];

interface TimezoneSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
}

export function TimezoneSelect({ value, onChange, id, className }: TimezoneSelectProps) {
  const options = useMemo(() => {
    let all: string[] = [];
    try {
      const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
        .supportedValuesOf?.("timeZone");
      if (Array.isArray(supported) && supported.length > 0) {
        all = supported;
      }
    } catch {
      // Fallback to curated list
    }

    const commonSet = new Set(COMMON_TIMEZONES);
    const extra = all.filter((tz) => !commonSet.has(tz));
    const currentMissing =
      value && !commonSet.has(value) && !extra.includes(value) ? [value] : [];

    return {
      priority: [...currentMissing, ...COMMON_TIMEZONES],
      other: extra,
    };
  }, [value]);

  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={
        className ||
        "mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
      }
    >
      <optgroup label="Zonas más frecuentes">
        {options.priority.map((tz) => (
          <option key={tz} value={tz}>
            {formatFriendlyTimezone(tz)}
          </option>
        ))}
      </optgroup>
      {options.other.length > 0 && (
        <optgroup label="Todas las zonas horarias">
          {options.other.map((tz) => (
            <option key={tz} value={tz}>
              {formatFriendlyTimezone(tz)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
