"use client";

import React, { useEffect, useState } from "react";
import { CalendarOff, Globe, Minus, Plus, Trash2, Users } from "lucide-react";
import type {
  AdminException,
  AdminSessionType,
  AdminTemplate,
} from "./AdminScheduleTabs";

export interface AdminHostSettings {
  hostTimezone: string;
  hostLocationLabel: string;
  travelNotice: string;
}

const LOCATION_PRESETS = [
  { label: "Argentina (Buenos Aires)", tz: "America/Argentina/Buenos_Aires", short: "Argentina" },
  { label: "España (Madrid)", tz: "Europe/Madrid", short: "Madrid, España" },
  { label: "EE.UU. Este (Miami / NY)", tz: "America/New_York", short: "Miami / NY" },
  { label: "EE.UU. Oeste (LA)", tz: "America/Los_Angeles", short: "Los Ángeles" },
  { label: "México (CDMX)", tz: "America/Mexico_City", short: "Ciudad de México" },
  { label: "Reino Unido (Londres)", tz: "Europe/London", short: "Londres" },
  { label: "Colombia (Bogotá)", tz: "America/Bogota", short: "Bogotá" },
  { label: "Chile (Santiago)", tz: "America/Santiago", short: "Santiago" },
  { label: "Uruguay (Montevideo)", tz: "America/Montevideo", short: "Montevideo" },
] as const;

const WEEK_DAYS_ORDERED = [
  { dow: 1, name: "Lunes", short: "Lun" },
  { dow: 2, name: "Martes", short: "Mar" },
  { dow: 3, name: "Miércoles", short: "Mié" },
  { dow: 4, name: "Jueves", short: "Jue" },
  { dow: 5, name: "Viernes", short: "Vie" },
  { dow: 6, name: "Sábado", short: "Sáb" },
  { dow: 0, name: "Domingo", short: "Dom" },
] as const;

const QUICK_BLOCKS = [
  { label: "Mañana (10:00–13:00)", start: "10:00", end: "13:00" },
  { label: "Tarde (15:00–18:00)", start: "15:00", end: "18:00" },
  { label: "Noche (19:00–22:00)", start: "19:00", end: "22:00" },
] as const;

interface AdminVisualScheduleProps {
  hostSettings: AdminHostSettings;
  sessionTypes: AdminSessionType[];
  templates: AdminTemplate[];
  exceptions: AdminException[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminVisualSchedule({
  hostSettings,
  sessionTypes,
  templates,
  exceptions,
  onFeedback,
  onRefresh,
}: AdminVisualScheduleProps) {
  const [selectedTypeId, setSelectedTypeId] = useState(
    () => sessionTypes.find((s) => s.is_active === 1)?.id ?? sessionTypes[0]?.id ?? ""
  );
  const [hostTz, setHostTz] = useState(hostSettings.hostTimezone);
  const [hostLabel, setHostLabel] = useState(hostSettings.hostLocationLabel);
  const [travelNotice, setTravelNotice] = useState(hostSettings.travelNotice);
  const [savingLocation, setSavingLocation] = useState(false);

  // Per-day inline add form
  const [addingDow, setAddingDow] = useState<number | null>(null);
  const [newStart, setNewStart] = useState("18:00");
  const [newEnd, setNewEnd] = useState("21:00");
  const [newCapacity, setNewCapacity] = useState(1);

  // Quick day-off / special date form
  const [exDate, setExDate] = useState("");
  const [exIsClosed, setExIsClosed] = useState(true);
  const [exStart, setExStart] = useState("18:00");
  const [exEnd, setExEnd] = useState("21:00");
  const [exCap, setExCap] = useState(1);
  const [exReason, setExReason] = useState("");

  useEffect(() => {
    setHostTz(hostSettings.hostTimezone);
    setHostLabel(hostSettings.hostLocationLabel);
    setTravelNotice(hostSettings.travelNotice);
  }, [hostSettings]);

  useEffect(() => {
    if (!selectedTypeId && sessionTypes.length > 0) {
      setSelectedTypeId(sessionTypes.find((s) => s.is_active === 1)?.id ?? sessionTypes[0].id);
    }
  }, [selectedTypeId, sessionTypes]);

  const activeSession = sessionTypes.find((s) => s.id === selectedTypeId) ?? sessionTypes[0] ?? null;

  const saveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLocation(true);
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
          ? `Ubicación actualizada a ${hostLabel} (${hostTz}). Todos los horarios del calendario ya se convirtieron automáticamente.`
          : json.error || "No se pudo guardar la ubicación."
      );
      if (json.ok) await onRefresh();
    } finally {
      setSavingLocation(false);
    }
  };

  const handleAddInterval = async (dayOfWeek: number, start = newStart, end = newEnd, cap = newCapacity) => {
    if (!activeSession) return;
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionTypeId: activeSession.id,
        dayOfWeek,
        startTimeAr: start,
        endTimeAr: end,
        capacityOverride: cap,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Horario agregado." : json.error || "Error al agregar horario.");
    if (json.ok) {
      setAddingDow(null);
      await onRefresh();
    }
  };

  const handleAdjustCapacity = async (tpl: AdminTemplate, delta: number) => {
    const baseCap = tpl.capacity_override ?? activeSession?.default_capacity ?? 1;
    const nextCap = Math.max(1, Math.min(50, baseCap + delta));
    if (nextCap === baseCap) return;

    const res = await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tpl.id, capacityOverride: nextCap }),
    });
    if (res.ok) {
      onFeedback(`Cupo del intervalo ${tpl.start_time_ar}–${tpl.end_time_ar} actualizado a ${nextCap} persona(s).`);
      await onRefresh();
    }
  };

  const handleDeleteInterval = async (id: string) => {
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onFeedback("Franja eliminada.");
      await onRefresh();
    }
  };

  const handleSaveException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exDate) return;
    const res = await fetch("/api/admin/exceptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionTypeId: exIsClosed ? null : activeSession?.id ?? null,
        dateAr: exDate,
        isClosed: exIsClosed,
        startTimeAr: exIsClosed ? null : exStart,
        endTimeAr: exIsClosed ? null : exEnd,
        capacityOverride: exIsClosed ? null : exCap,
        reason: exReason || (exIsClosed ? "Día libre" : "Horario especial"),
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Fecha especial / día libre guardado." : json.error || "Error al guardar.");
    if (json.ok) {
      setExDate("");
      setExReason("");
      await onRefresh();
    }
  };

  const handleDeleteException = async (id: string) => {
    await fetch(`/api/admin/exceptions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  };

  return (
    <div className="mt-6 space-y-8">
      {/* 1. Ubicación actual y modo viaje fuera de Argentina */}
      <form onSubmit={saveLocation} className="border hairline-gold bg-surface p-6">
        <div className="flex flex-wrap items-center gap-2 text-gold">
          <Globe className="h-5 w-5" />
          <h2 className="font-display text-2xl text-ivory">
            Dónde estás ahora (Argentina o de viaje)
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-mist">
          Si viajás fuera de Argentina, elegí tu destino acá. Toda tu semana se ajusta a tu hora
          local y los visitantes ven la conversión automática a su país sin que tengas que cambiar
          tus horarios uno por uno.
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
            Etiqueta visible en agenda (general, sin dirección exacta)
            <input
              required
              value={hostLabel}
              onChange={(e) => setHostLabel(e.target.value)}
              placeholder="Ej. Argentina o Horario europeo"
              className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <label className="text-xs text-mist">
            Zona horaria (IANA)
            <input
              required
              value={hostTz}
              onChange={(e) => setHostTz(e.target.value)}
              placeholder="America/Argentina/Buenos_Aires"
              className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 font-mono text-xs text-ivory"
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
          Seguridad: cambiá la zona horaria sin exponer tu ciudad exacta ni dónde hacés presenciales.
          Las reservas ya confirmadas se guardan en UTC y <strong className="text-ivory">nunca se mueven</strong> al cambiar tu zona horaria.
        </p>

        <button
          type="submit"
          disabled={savingLocation}
          className="mt-4 min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
        >
          {savingLocation ? "Guardando..." : "Guardar ubicación y zona horaria"}
        </button>
      </form>

      {/* 2. Grilla semanal visual: días, horas y cupo por intervalo */}
      <section className="border hairline-subtle bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline-subtle pb-4">
          <div>
            <h2 className="font-display text-2xl text-ivory">
              Tus días, horarios y personas por intervalo
            </h2>
            <p className="mt-1 text-xs text-mist">
              Horarios expresados en tu hora actual: <strong className="text-ivory">{hostLabel}</strong> ({hostTz}).
              Usá <strong>− / +</strong> en cualquier bloque para decidir cuántas personas atendés en ese intervalo.
            </p>
          </div>

          {sessionTypes.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-mist">
              <span>Sesión:</span>
              <select
                value={selectedTypeId}
                onChange={(e) => setSelectedTypeId(e.target.value)}
                className="min-h-[42px] border hairline-gold bg-void px-3 text-sm text-ivory"
              >
                {sessionTypes.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title} ({st.duration_minutes} min)
                    {st.is_active === 0 ? " — Inactiva" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {WEEK_DAYS_ORDERED.map((day) => {
            const dayTpls = templates.filter(
              (t) => t.session_type_id === activeSession?.id && t.day_of_week === day.dow
            );
            const isAddingHere = addingDow === day.dow;

            return (
              <div
                key={day.dow}
                className="flex flex-col justify-between border hairline-subtle bg-void/85 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between border-b hairline-subtle pb-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gold">
                      {day.name}
                    </span>
                    <span className="text-[11px] text-mist">
                      {dayTpls.length === 0 ? "Libre" : `${dayTpls.length} franja(s)`}
                    </span>
                  </div>

                  {dayTpls.length === 0 ? (
                    <p className="py-5 text-center text-xs text-mist">Sin atención</p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {dayTpls.map((tpl) => {
                        const cap = tpl.capacity_override ?? activeSession?.default_capacity ?? 1;
                        return (
                          <div key={tpl.id} className="border hairline-gold/60 bg-surface p-2.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-ivory tabular-nums">
                                {tpl.start_time_ar}–{tpl.end_time_ar}
                              </span>
                              <button
                                type="button"
                                aria-label={`Eliminar franja ${tpl.start_time_ar}-${tpl.end_time_ar}`}
                                onClick={() => handleDeleteInterval(tpl.id)}
                                className="p-1 text-mist hover:text-crimson-bright"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-1 border-t hairline-subtle pt-2">
                              <span className="inline-flex items-center gap-1 text-[11px] text-mist">
                                <Users className="h-3 w-3 text-gold" />
                                Cupo
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Restar 1 cupo"
                                  onClick={() => handleAdjustCapacity(tpl, -1)}
                                  className="flex h-7 w-7 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[1.5rem] text-center text-xs font-semibold text-ivory tabular-nums">
                                  {cap}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Sumar 1 cupo"
                                  onClick={() => handleAdjustCapacity(tpl, 1)}
                                  className="flex h-7 w-7 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-2">
                  {isAddingHere ? (
                    <div className="space-y-2 border hairline-gold bg-surface p-2.5">
                      <div className="flex flex-wrap gap-1">
                        {QUICK_BLOCKS.map((b) => (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() => {
                              setNewStart(b.start);
                              setNewEnd(b.end);
                            }}
                            className="border hairline-subtle bg-void px-2 py-1 text-[10px] text-mist hover:border-gold hover:text-ivory"
                          >
                            {b.start}–{b.end}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="time"
                          value={newStart}
                          onChange={(e) => setNewStart(e.target.value)}
                          className="border hairline-subtle bg-void px-1.5 py-1 text-xs text-ivory"
                        />
                        <input
                          type="time"
                          value={newEnd}
                          onChange={(e) => setNewEnd(e.target.value)}
                          className="border hairline-subtle bg-void px-1.5 py-1 text-xs text-ivory"
                        />
                      </div>
                      <label className="flex items-center justify-between text-[11px] text-mist">
                        <span>Personas:</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={newCapacity}
                          onChange={(e) => setNewCapacity(Number(e.target.value))}
                          className="w-14 border hairline-subtle bg-void px-2 py-1 text-xs text-ivory"
                        />
                      </label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddInterval(day.dow)}
                          className="flex-1 bg-crimson py-1.5 text-[11px] font-semibold text-white"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingDow(null)}
                          className="border hairline-subtle px-2 py-1.5 text-[11px] text-mist"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!activeSession}
                      onClick={() => {
                        setAddingDow(day.dow);
                        setNewCapacity(activeSession?.default_capacity ?? 1);
                      }}
                      className="w-full min-h-[38px] border border-dashed hairline-gold text-xs text-gold hover:bg-surface disabled:opacity-40"
                    >
                      + Agregar hora
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Bloque rápido de días libres / fechas especiales */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleSaveException} className="space-y-3 border hairline-gold bg-surface p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-gold">
            <CalendarOff className="h-4 w-4" />
            <h2 className="font-display text-2xl text-ivory">Marcar día libre o fecha especial</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs text-mist">
              Fecha
              <input
                required
                type="date"
                value={exDate}
                onChange={(e) => setExDate(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Motivo (opcional)
              <input
                value={exReason}
                onChange={(e) => setExReason(e.target.value)}
                placeholder="Ej. Día libre / Vuelo"
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-ivory">
            <input
              type="checkbox"
              checked={exIsClosed}
              onChange={(e) => setExIsClosed(e.target.checked)}
            />
            Cerrar el día completo (no tomar reservas esa fecha)
          </label>

          {!exIsClosed && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs text-mist">
                Hora inicio
                <input
                  type="time"
                  value={exStart}
                  onChange={(e) => setExStart(e.target.value)}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                />
              </label>
              <label className="text-xs text-mist">
                Hora fin
                <input
                  type="time"
                  value={exEnd}
                  onChange={(e) => setExEnd(e.target.value)}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                />
              </label>
              <label className="text-xs text-mist">
                Personas (cupo)
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={exCap}
                  onChange={(e) => setExCap(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                />
              </label>
            </div>
          )}

          <button type="submit" className="min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase text-white">
            Guardar fecha
          </button>
        </form>

        <div className="border hairline-subtle bg-surface p-6 lg:col-span-6">
          <h3 className="font-display text-2xl text-ivory">Días libres y excepciones activas</h3>
          {exceptions.length === 0 ? (
            <p className="mt-3 text-xs text-mist">No hay días bloqueados ni excepciones cargadas.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {exceptions.map((ex) => (
                <li key={ex.id} className="flex items-center justify-between border hairline-subtle bg-void px-3.5 py-2.5">
                  <span>
                    <strong className="text-ivory">{ex.date_ar}</strong> —{" "}
                    {ex.is_closed
                      ? "Día libre (Cerrado)"
                      : `${ex.start_time_ar}–${ex.end_time_ar} (cap. ${ex.capacity_override ?? 1})`}
                    {ex.reason && !(ex.is_closed && ex.reason.toLowerCase() === "día libre")
                      ? ` · ${ex.reason}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteException(ex.id)}
                    className="text-xs text-crimson-bright hover:underline"
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
