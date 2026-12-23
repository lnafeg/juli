"use client";

import React, { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import type { AdminSessionType, AdminTemplate } from "./AdminScheduleTabs";
import type { AdminHostSettings } from "./AdminTravelCard";
import { sortWeeklyTemplatesChronologically } from "@/lib/admin-labels";

const WEEK_DAYS_ORDERED = [
  { dow: 1, name: "Lunes" },
  { dow: 2, name: "Martes" },
  { dow: 3, name: "Miércoles" },
  { dow: 4, name: "Jueves" },
  { dow: 5, name: "Viernes" },
  { dow: 6, name: "Sábado" },
  { dow: 0, name: "Domingo" },
] as const;

interface AdminWeeklyFallbackProps {
  hostSettings: AdminHostSettings;
  activeSession: AdminSessionType | null;
  templates: AdminTemplate[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminWeeklyFallback({
  hostSettings,
  activeSession,
  templates,
  onFeedback,
  onRefresh,
}: AdminWeeklyFallbackProps) {
  const [addingDow, setAddingDow] = useState<number | null>(null);
  const [newStart, setNewStart] = useState("18:00");
  const [newEnd, setNewEnd] = useState("21:00");
  const [newCapacity, setNewCapacity] = useState(1);
  const [togglingMaster, setTogglingMaster] = useState(false);
  const [confirmEnable, setConfirmEnable] = useState(false);

  const weeklyEnabled = Boolean(hostSettings.weeklyTemplatesEnabled);
  const sortedTemplates = sortWeeklyTemplatesChronologically(templates);
  const sessionTemplates = activeSession
    ? sortedTemplates.filter((t) => t.session_type_id === activeSession.id)
    : [];

  const applyMasterToggle = async (next: boolean) => {
    setTogglingMaster(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weeklyTemplatesEnabled: next }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      onFeedback(
        json.ok
          ? next
            ? "Horario fijo semanal encendido. Ahora también se ofrecen los horarios repetidos de cada semana."
            : "Horario fijo semanal apagado. Solo se publican las fechas puntuales que liberes arriba."
          : json.error || "No se pudo cambiar el interruptor."
      );
      if (json.ok) {
        setConfirmEnable(false);
        await onRefresh();
      }
    } finally {
      setTogglingMaster(false);
    }
  };

  const handleAddInterval = async (dayOfWeek: number) => {
    if (!activeSession) return;
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionTypeId: activeSession.id,
        dayOfWeek,
        startTimeAr: newStart,
        endTimeAr: newEnd,
        capacityOverride: newCapacity,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Horario fijo agregado." : json.error || "No se pudo agregar el horario.");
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
      onFeedback(`Personas por horario actualizado a ${nextCap}.`);
      await onRefresh();
    }
  };

  const handleDeleteInterval = async (id: string) => {
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onFeedback("Horario fijo eliminado.");
      await onRefresh();
    }
  };

  return (
    <section className="border-t hairline-subtle pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-2xl text-ivory">
            Horario fijo semanal:{" "}
            <span className={weeklyEnabled ? "text-gold" : "text-mist"}>
              {weeklyEnabled ? "encendido" : "apagado"}
            </span>
          </h3>
          <p className="mt-1 text-sm text-mist">
            {weeklyEnabled
              ? "Se repiten cada semana salvo cuando liberás o bloqueás una fecha puntual arriba."
              : "Mientras esté apagado, los horarios de ejemplo no se publican. Solo rigen las fechas puntuales que liberes en el calendario."}
          </p>
        </div>

        <button
          type="button"
          aria-pressed={weeklyEnabled}
          disabled={togglingMaster}
          onClick={() => {
            if (weeklyEnabled) {
              void applyMasterToggle(false);
            } else {
              setConfirmEnable(true);
            }
          }}
          className={`min-h-[44px] border px-5 text-sm font-medium ${
            weeklyEnabled
              ? "border-gold bg-elevated text-gold"
              : "hairline-subtle bg-void text-ivory hover:border-gold"
          }`}
        >
          {weeklyEnabled ? "Apagar horario fijo" : "Encender horario fijo"}
        </button>
      </div>

      {confirmEnable && !weeklyEnabled && (
        <div
          role="alertdialog"
          aria-labelledby="weekly-confirm-title"
          className="mt-4 space-y-3 border-l-2 border-gold bg-surface/80 px-5 py-4 text-sm"
        >
          <p id="weekly-confirm-title" className="font-medium text-gold">
            Revisá qué se publicaría antes de encender el horario fijo
          </p>
          {sortedTemplates.length === 0 ? (
            <p className="text-mist">No hay horarios fijos cargados todavía.</p>
          ) : (
            <ul className="space-y-1 text-xs text-ivory">
              {sortedTemplates.map((t) => {
                const dayName = WEEK_DAYS_ORDERED.find((d) => d.dow === t.day_of_week)?.name || "Día";
                return (
                  <li key={t.id}>
                    {dayName} · {t.start_time_ar}–{t.end_time_ar}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-mist">
            Si alguno no corresponde, eliminalo abajo antes de encender. Total:{" "}
            {sortedTemplates.length}{" "}
            {sortedTemplates.length === 1 ? "franja repetida" : "franjas repetidas"}.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={togglingMaster}
              onClick={() => void applyMasterToggle(true)}
              className="min-h-[44px] bg-crimson px-5 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              Confirmar y encender
            </button>
            <button
              type="button"
              onClick={() => setConfirmEnable(false)}
              className="min-h-[44px] border hairline-subtle px-5 text-sm text-ivory hover:border-gold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <details className="mt-4">
        <summary className="min-h-[44px] cursor-pointer py-2 text-sm text-gold hover:text-ivory">
          Ver horarios fijos de {activeSession?.title || "esta sesión"} ({sessionTemplates.length})
        </summary>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WEEK_DAYS_ORDERED.map((day) => {
            const dayTpls = sessionTemplates.filter((t) => t.day_of_week === day.dow);
            const isAddingHere = addingDow === day.dow;

            return (
              <div key={day.dow} className="border-t hairline-gold pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gold">{day.name}</span>
                  <span className="text-xs text-mist">{dayTpls.length}</span>
                </div>

                {dayTpls.length === 0 ? (
                  <p className="py-3 text-xs text-mist">Sin horario fijo</p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {dayTpls.map((tpl) => {
                      const cap = tpl.capacity_override ?? activeSession?.default_capacity ?? 1;
                      return (
                        <li key={tpl.id} className="border-l border-gold/50 bg-surface/60 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-ivory tabular-nums">
                              {tpl.start_time_ar}–{tpl.end_time_ar}
                            </span>
                            <button
                              type="button"
                              aria-label={`Quitar horario fijo ${day.name} ${tpl.start_time_ar}-${tpl.end_time_ar}`}
                              onClick={() => handleDeleteInterval(tpl.id)}
                              className="inline-flex h-11 w-11 items-center justify-center border hairline-subtle text-mist hover:border-[#f87171] hover:text-[#fca5a5]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-mist">
                            <span>Personas por horario</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label="Restar 1 persona por horario"
                                onClick={() => handleAdjustCapacity(tpl, -1)}
                                className="inline-flex h-11 w-11 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
                              >
                                <Minus className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <span className="min-w-[2rem] text-center text-sm font-medium text-ivory tabular-nums">
                                {cap}
                              </span>
                              <button
                                type="button"
                                aria-label="Sumar 1 persona por horario"
                                onClick={() => handleAdjustCapacity(tpl, 1)}
                                className="inline-flex h-11 w-11 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
                              >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="mt-3">
                  {isAddingHere ? (
                    <div className="space-y-2 border-l border-gold bg-surface/60 p-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs text-mist">
                          Desde
                          <input
                            type="time"
                            value={newStart}
                            onChange={(e) => setNewStart(e.target.value)}
                            className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-xs text-ivory"
                          />
                        </label>
                        <label className="text-xs text-mist">
                          Hasta
                          <input
                            type="time"
                            value={newEnd}
                            onChange={(e) => setNewEnd(e.target.value)}
                            className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-xs text-ivory"
                          />
                        </label>
                      </div>
                      <label className="block text-xs text-mist">
                        Personas por horario
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={newCapacity}
                          onChange={(e) => setNewCapacity(Number(e.target.value))}
                          className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddInterval(day.dow)}
                          className="min-h-[44px] flex-1 bg-crimson text-xs font-medium text-white"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingDow(null)}
                          className="min-h-[44px] border hairline-subtle px-3 text-xs text-mist hover:text-ivory"
                        >
                          Cancelar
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
                      className="min-h-[44px] w-full border border-dashed hairline-gold text-xs text-gold hover:bg-surface disabled:opacity-40"
                    >
                      + Agregar horario fijo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
