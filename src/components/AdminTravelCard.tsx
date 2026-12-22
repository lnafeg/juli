"use client";

import React, { useEffect, useState } from "react";
import { TimezoneSelect } from "./TimezoneSelect";
import { formatShortZoneLabel } from "@/lib/timezone-label";

export interface AdminHostSettings {
  hostTimezone: string;
  hostLocationLabel: string;
  travelNotice: string;
  weeklyTemplatesEnabled?: boolean;
}

interface AdminTravelCardProps {
  hostSettings: AdminHostSettings;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminTravelCard({ hostSettings, onFeedback, onRefresh }: AdminTravelCardProps) {
  const [hostTz, setHostTz] = useState(hostSettings.hostTimezone);
  const [travelNotice, setTravelNotice] = useState(hostSettings.travelNotice);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHostTz(hostSettings.hostTimezone);
    setTravelNotice(hostSettings.travelNotice);
  }, [hostSettings.hostTimezone, hostSettings.travelNotice]);

  const label = formatShortZoneLabel(hostTz);

  const saveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostTimezone: hostTz,
          hostLocationLabel: label,
          travelNotice,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      onFeedback(
        json.ok
          ? `Ubicación habitual actualizada a ${label}. Las fechas que ya liberaste conservan su propia zona.`
          : json.error || "No se pudo guardar la ubicación habitual."
      );
      if (json.ok) await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <details className="border-t hairline-subtle pt-6">
      <summary className="min-h-[44px] cursor-pointer py-2 font-display text-2xl text-ivory hover:text-gold">
        Ubicación habitual para fechas nuevas ({hostSettings.hostLocationLabel})
      </summary>
      <form onSubmit={saveLocation} className="mt-4 space-y-4">
        <p className="max-w-2xl text-sm leading-relaxed text-mist">
          Solo propone el punto de partida al abrir un día nuevo. La zona elegida en cada fecha
          del calendario siempre manda y no mueve fechas ya liberadas ni citas confirmadas.
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-xs text-mist">
            Ubicación habitual
            <TimezoneSelect
              value={hostTz}
              onChange={setHostTz}
              className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <label className="block text-xs text-mist">
            Aviso público opcional (sin ciudad ni fechas exactas)
            <input
              value={travelNotice}
              onChange={(e) => setTravelNotice(e.target.value)}
              placeholder="Ej. Esta semana en horario europeo (solo online)"
              className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] border hairline-gold px-5 text-sm text-gold hover:bg-elevated disabled:opacity-60"
        >
          {saving ? "Guardando…" : "Guardar ubicación habitual"}
        </button>
      </form>
    </details>
  );
}
