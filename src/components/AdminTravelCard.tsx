"use client";

import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { TimezoneSelect } from "./TimezoneSelect";

export interface AdminHostSettings {
  hostTimezone: string;
  hostLocationLabel: string;
  travelNotice: string;
}

const LOCATION_PRESETS = [
  { label: "Argentina (Buenos Aires)", tz: "America/Argentina/Buenos_Aires", short: "Argentina" },
  { label: "España (Madrid)", tz: "Europe/Madrid", short: "Horario europeo" },
  { label: "EE.UU. Este (Miami / NY)", tz: "America/New_York", short: "Costa Este EE.UU." },
  { label: "EE.UU. Oeste (LA)", tz: "America/Los_Angeles", short: "Costa Oeste EE.UU." },
  { label: "México (CDMX)", tz: "America/Mexico_City", short: "México" },
  { label: "Reino Unido (Londres)", tz: "Europe/London", short: "Reino Unido" },
  { label: "Colombia (Bogotá)", tz: "America/Bogota", short: "Colombia" },
  { label: "Chile (Santiago)", tz: "America/Santiago", short: "Chile" },
  { label: "Uruguay (Montevideo)", tz: "America/Montevideo", short: "Uruguay" },
] as const;

interface AdminTravelCardProps {
  hostSettings: AdminHostSettings;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminTravelCard({ hostSettings, onFeedback, onRefresh }: AdminTravelCardProps) {
  const [hostTz, setHostTz] = useState(hostSettings.hostTimezone);
  const [hostLabel, setHostLabel] = useState(hostSettings.hostLocationLabel);
  const [travelNotice, setTravelNotice] = useState(hostSettings.travelNotice);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setHostTz(hostSettings.hostTimezone);
    setHostLabel(hostSettings.hostLocationLabel);
    setTravelNotice(hostSettings.travelNotice);
  }, [hostSettings]);

  const saveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostTimezone: hostTz,
          hostLocationLabel: hostLabel,
          travelNotice,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      onFeedback(
        json.ok
          ? `Ubicación actualizada a ${hostLabel} (${hostTz}). Las citas ya confirmadas en UTC no se movieron.`
          : json.error || "No se pudo guardar la ubicación."
      );
      if (json.ok) await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={saveLocation} className="border hairline-gold bg-surface p-6">
      <div className="flex flex-wrap items-center gap-2 text-gold">
        <Globe className="h-5 w-5" />
        <h2 className="font-display text-2xl text-ivory">
          Dónde estás ahora (Argentina o de viaje)
        </h2>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mist">
        Si viajás fuera de Argentina, elegí tu zona acá. Toda tu disponibilidad futura se recalcula
        sin mover las reservas ya confirmadas (guardadas en UTC).
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {LOCATION_PRESETS.map((preset) => {
          const active = hostTz === preset.tz;
          return (
            <button
              key={preset.tz}
              type="button"
              onClick={() => {
                setHostTz(preset.tz);
                setHostLabel(preset.short);
              }}
              className={`min-h-[38px] border px-3 text-xs transition-colors ${
                active
                  ? "border-gold bg-elevated font-semibold text-ivory"
                  : "hairline-subtle bg-void text-mist hover:border-ivory/40 hover:text-ivory"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="text-xs text-mist">
          Etiqueta visible (general, sin dirección exacta)
          <input
            required
            value={hostLabel}
            onChange={(e) => setHostLabel(e.target.value)}
            placeholder="Ej. Argentina o Horario europeo"
            className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
          />
        </label>
        <label className="text-xs text-mist">
          Zona horaria
          <TimezoneSelect
            value={hostTz}
            onChange={setHostTz}
            className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
          />
        </label>
        <label className="text-xs text-mist">
          Aviso de viaje opcional (evitá ciudad o fechas exactas)
          <input
            value={travelNotice}
            onChange={(e) => setTravelNotice(e.target.value)}
            placeholder="Ej. Esta semana en horario europeo (solo online)"
            className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
          />
        </label>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-mist">
        Seguridad: usá referencias generales sin exponer tu ciudad exacta ni dónde hacés
        presenciales.
      </p>

      <button
        type="submit"
        disabled={saving}
        className="mt-4 min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
      >
        {saving ? "Guardando..." : "Guardar ubicación y zona horaria"}
      </button>
    </form>
  );
}
