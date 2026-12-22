"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { AdminBooking } from "./AdminDashboard";
import type { AdminException, AdminSessionType } from "./AdminScheduleTabs";
import type { AdminHostSettings } from "./AdminTravelCard";
import { TimezoneSelect } from "./TimezoneSelect";
import {
  BOOKING_STATUS_LABELS,
  formatMoney,
  formatReadableDate,
  formatTimeInZone,
  isPlaceholderText,
} from "@/lib/admin-labels";
import { formatShortZoneLabel } from "@/lib/timezone-label";

const QUICK_BLOCKS = [
  { label: "Mañana", start: "10:00", end: "13:00" },
  { label: "Tarde", start: "14:00", end: "17:00" },
  { label: "Noche", start: "18:00", end: "21:00" },
] as const;

const ZONE_PRESETS = [
  { short: "Argentina", tz: "America/Argentina/Buenos_Aires" },
  { short: "España", tz: "Europe/Madrid" },
  { short: "EE. UU. Este", tz: "America/New_York" },
  { short: "México", tz: "America/Mexico_City" },
  { short: "Reino Unido", tz: "Europe/London" },
  { short: "Colombia", tz: "America/Bogota" },
  { short: "Chile", tz: "America/Santiago" },
  { short: "Uruguay", tz: "America/Montevideo" },
] as const;

interface AdminDateEditorProps {
  selectedDate: string;
  isPastDate: boolean;
  hostSettings: AdminHostSettings;
  activeSession: AdminSessionType | null;
  selectedDateExceptions: AdminException[];
  selectedDateBookings: AdminBooking[];
  onBookingAction: (id: string, action: string) => Promise<void>;
  onDeleteException: (id: string) => Promise<void>;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
  onGoToSessions: () => void;
}

export function AdminDateEditor({
  selectedDate,
  isPastDate,
  hostSettings,
  activeSession,
  selectedDateExceptions,
  selectedDateBookings,
  onBookingAction,
  onDeleteException,
  onFeedback,
  onRefresh,
  onGoToSessions,
}: AdminDateEditorProps) {
  const [mode, setMode] = useState<"open" | "closed">("open");
  const [exStart, setExStart] = useState("18:00");
  const [exEnd, setExEnd] = useState("21:00");
  const [exCap, setExCap] = useState(1);
  const [exTz, setExTz] = useState(hostSettings.hostTimezone);
  const [exReason, setExReason] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const firstOpenWithZone = selectedDateExceptions.find(
    (e) => e.is_closed === 0 && e.host_timezone
  );
  const selectedDayTz = firstOpenWithZone?.host_timezone || hostSettings.hostTimezone;

  useEffect(() => {
    setExTz(firstOpenWithZone?.host_timezone || hostSettings.hostTimezone);
  }, [selectedDate, firstOpenWithZone?.host_timezone, hostSettings.hostTimezone]);

  const effectiveLocationLabel = formatShortZoneLabel(exTz);
  const sessionInactive = activeSession ? activeSession.is_active === 0 : true;
  const sessionHasPlaceholder = activeSession
    ? isPlaceholderText(activeSession.description) ||
      (activeSession.require_throne_tribute !== 0 &&
        isPlaceholderText(activeSession.throne_item_name))
    : true;
  const releaseBlocked = mode === "open" && (!activeSession || sessionInactive || sessionHasPlaceholder);

  const activeBookingsCount = selectedDateBookings.filter(
    (b) => b.status === "confirmed" || b.status === "held" || b.status === "manual_review"
  ).length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (releaseBlocked) {
      onFeedback(
        "Completá y activá primero la sesión en «Sesiones y tributo» antes de liberar una fecha."
      );
      return;
    }

    setSaving(true);
    try {
      const isClosed = mode === "closed";
      const res = await fetch("/api/admin/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionTypeId: isClosed ? null : activeSession?.id ?? null,
          dateAr: selectedDate,
          isClosed,
          startTimeAr: isClosed ? null : exStart,
          endTimeAr: isClosed ? null : exEnd,
          capacityOverride: isClosed ? null : exCap,
          hostTimezone: isClosed ? null : exTz,
          hostLocationLabel: isClosed ? null : effectiveLocationLabel,
          reason: exReason || (isClosed ? "Día bloqueado" : null),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      onFeedback(
        json.ok
          ? isClosed
            ? `Día ${selectedDate} bloqueado. No se podrán hacer nuevas reservas.`
            : `Fecha liberada: ${effectiveLocationLabel} · ${exStart}–${exEnd}.`
          : json.error || "No se pudo guardar la fecha."
      );
      if (json.ok) {
        setExReason("");
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 border-t hairline-gold pt-5 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
      <div>
        <p className="text-xs text-gold">Fecha elegida</p>
        <h3 className="mt-0.5 font-display text-3xl text-ivory">
          {formatReadableDate(selectedDate)}
        </h3>
        {isPastDate && (
          <p className="mt-1 text-xs text-mist">
            Esta fecha ya pasó. Solo podés consultar las reservas registradas.
          </p>
        )}
      </div>

      {/* Reservas en esta fecha */}
      <section className="space-y-3 border-b hairline-subtle pb-5">
        <h4 className="text-sm font-medium text-ivory">
          Reservas en esta fecha ({selectedDateBookings.length})
        </h4>
        {selectedDateBookings.length === 0 ? (
          <p className="text-sm text-mist">Todavía nadie reservó en esta fecha.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {selectedDateBookings.map((b) => (
              <li key={b.id} className="space-y-2 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ivory tabular-nums">
                    {formatTimeInZone(b.slotStartUtc, selectedDayTz)} · {b.expectedItemName}
                  </span>
                  <span className="text-xs text-gold">
                    {BOOKING_STATUS_LABELS[b.status] || b.status}
                  </span>
                </div>
                <p className="text-xs text-mist">
                  {formatMoney(b.expectedAmountMinor, b.expectedCurrency)}
                  {b.throneGifterUsername ? ` · ${b.throneGifterUsername}` : ""}
                  {b.codeHint ? ` · Cód. terminación ${b.codeHint}` : ""}
                </p>
                {b.manualReviewReason && (
                  <p className="text-xs text-[#fca5a5]">{b.manualReviewReason}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {(b.status === "manual_review" || b.status === "held") && (
                    <button
                      type="button"
                      onClick={() => onBookingAction(b.id, "approve")}
                      className="min-h-[44px] bg-crimson px-4 text-xs font-medium text-white hover:bg-[#dc1e63]"
                    >
                      Aprobar
                    </button>
                  )}
                  {b.status !== "cancelled" &&
                    b.status !== "completed" &&
                    b.status !== "expired" && (
                      <button
                        type="button"
                        onClick={() => onBookingAction(b.id, "reject")}
                        className="min-h-[44px] border border-[#f87171]/60 px-4 text-xs text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                      >
                        Cancelar
                      </button>
                    )}
                  {b.status === "confirmed" && (
                    <>
                      <button
                        type="button"
                        onClick={() => onBookingAction(b.id, "complete")}
                        className="min-h-[44px] border hairline-gold px-4 text-xs text-gold hover:bg-elevated"
                      >
                        Completada
                      </button>
                      <button
                        type="button"
                        onClick={() => onBookingAction(b.id, "no_show")}
                        className="min-h-[44px] border hairline-subtle px-4 text-xs text-mist hover:text-ivory"
                      >
                        No se presentó
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Horarios ya cargados */}
      {selectedDateExceptions.length > 0 && (
        <section className="space-y-2 border-b hairline-subtle pb-5">
          <h4 className="text-sm font-medium text-ivory">Ya cargado en esta fecha</h4>
          <ul className="space-y-2">
            {selectedDateExceptions.map((ex) => {
              const isConfirming = confirmDeleteId === ex.id;
              return (
                <li
                  key={ex.id}
                  className="space-y-2 border-l-2 border-gold/60 bg-surface/70 px-3 py-2.5 text-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-ivory tabular-nums">
                        {ex.is_closed
                          ? "Día bloqueado (sin nuevas reservas)"
                          : `${ex.host_location_label || formatShortZoneLabel(ex.host_timezone || hostSettings.hostTimezone)} · ${ex.start_time_ar}–${ex.end_time_ar}`}
                      </p>
                      {!ex.is_closed && (
                        <p className="text-xs text-mist">
                          {ex.capacity_override ?? activeSession?.default_capacity ?? 1} persona(s) por horario
                        </p>
                      )}
                      {ex.reason && <p className="text-xs text-mist">{ex.reason}</p>}
                    </div>
                    <button
                      type="button"
                      aria-label="Quitar este horario"
                      onClick={() => setConfirmDeleteId(isConfirming ? null : ex.id)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center border hairline-subtle text-mist hover:border-[#f87171] hover:text-[#fca5a5]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {isConfirming && (
                    <div className="flex flex-wrap items-center gap-2 border-t hairline-subtle pt-2 text-xs">
                      <span className="text-mist">
                        Se guarda al instante y deja de aparecer para nuevas reservas.
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          setConfirmDeleteId(null);
                          await onDeleteException(ex.id);
                        }}
                        className="min-h-[44px] border border-[#f87171] bg-[#7f1d1d]/30 px-4 text-xs font-medium text-[#fca5a5]"
                      >
                        Sí, quitar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] border hairline-subtle px-4 text-xs text-ivory"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Formulario para liberar o bloquear */}
      {!isPastDate && (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Acción para esta fecha">
            <button
              type="button"
              aria-pressed={mode === "open"}
              onClick={() => setMode("open")}
              className={`min-h-[44px] border text-sm font-medium ${
                mode === "open"
                  ? "border-gold bg-elevated text-ivory"
                  : "hairline-subtle text-mist hover:text-ivory"
              }`}
            >
              Liberar horario
            </button>
            <button
              type="button"
              aria-pressed={mode === "closed"}
              onClick={() => setMode("closed")}
              className={`min-h-[44px] border text-sm font-medium ${
                mode === "closed"
                  ? "border-[#f87171] bg-[#7f1d1d]/25 text-[#fca5a5]"
                  : "hairline-subtle text-mist hover:text-ivory"
              }`}
            >
              Bloquear día
            </button>
          </div>

          <p className="text-xs leading-relaxed text-mist">
            {mode === "closed"
              ? "Bloquear impide reservas aunque tengas un horario fijo semanal encendido. Un día sin liberar simplemente no ofrece horarios."
              : "Solo se publican las fechas que liberás acá (y si la sesión está completa y activa)."}
          </p>

          {releaseBlocked && (
            <div className="space-y-2 border-l-2 border-[#f87171] bg-[#7f1d1d]/20 px-4 py-3 text-sm">
              <p className="font-medium text-[#fca5a5]">
                {!activeSession
                  ? "Primero creá una sesión para poder liberar fechas."
                  : sessionInactive
                    ? `La sesión «${activeSession.title}» está pausada.`
                    : `La sesión «${activeSession.title}» todavía tiene datos pendientes por completar.`}
              </p>
              <button
                type="button"
                onClick={onGoToSessions}
                className="min-h-[44px] border-b border-gold px-1 text-sm text-gold hover:text-ivory"
              >
                Completar y activar en Sesiones y tributo →
              </button>
            </div>
          )}

          {mode === "open" && (
            <>
              <div>
                <p className="text-xs text-mist">Atajos de horario</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {QUICK_BLOCKS.map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => {
                        setExStart(b.start);
                        setExEnd(b.end);
                      }}
                      className={`min-h-[44px] border px-3 text-xs ${
                        exStart === b.start && exEnd === b.end
                          ? "border-gold bg-elevated text-ivory"
                          : "hairline-subtle text-mist hover:border-gold hover:text-ivory"
                      }`}
                    >
                      {b.label} ({b.start}–{b.end})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs text-mist">
                  Desde *
                  <input
                    type="time"
                    required
                    value={exStart}
                    onChange={(e) => setExStart(e.target.value)}
                    className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  />
                </label>
                <label className="block text-xs text-mist">
                  Hasta *
                  <input
                    type="time"
                    required
                    value={exEnd}
                    onChange={(e) => setExEnd(e.target.value)}
                    className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  />
                </label>
                <label className="block text-xs text-mist">
                  Personas por horario *
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={exCap}
                    onChange={(e) => setExCap(Number(e.target.value))}
                    className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  />
                </label>
              </div>

              <div className="space-y-3 border-t hairline-subtle pt-4">
                <p className="text-sm font-medium text-ivory">
                  Zona horaria de esta fecha
                </p>
                <div className="flex flex-wrap gap-2">
                  {ZONE_PRESETS.map((preset) => {
                    const active = exTz === preset.tz;
                    return (
                      <button
                        key={preset.tz}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setExTz(preset.tz)}
                        className={`min-h-[44px] border px-3 text-xs ${
                          active
                            ? "border-gold bg-elevated font-medium text-ivory"
                            : "hairline-subtle text-mist hover:text-ivory"
                        }`}
                      >
                        {preset.short}
                      </button>
                    );
                  })}
                </div>

                <label className="block text-xs text-mist">
                  Elegir zona
                  <TimezoneSelect
                    value={exTz}
                    onChange={setExTz}
                    className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  />
                </label>

                <p className="border-l-2 border-gold bg-surface/60 px-3 py-2 text-sm text-ivory">
                  Se verá: <strong className="font-medium text-gold">{effectiveLocationLabel}</strong>{" "}
                  · <span className="tabular-nums">{exStart}–{exEnd}</span>
                </p>
              </div>
            </>
          )}

          {mode === "closed" && activeBookingsCount > 0 && (
            <p className="border-l-2 border-[#f87171] bg-[#7f1d1d]/20 px-3 py-2 text-xs text-[#fca5a5]">
              Esta fecha ya tiene {activeBookingsCount} reserva(s) activa(s). Bloquearla frena
              nuevas reservas, pero no cancela automáticamente las existentes.
            </p>
          )}

          <label className="block text-xs text-mist">
            Nota interna (opcional)
            <input
              value={exReason}
              onChange={(e) => setExReason(e.target.value)}
              placeholder={mode === "closed" ? "Ej. Día libre" : "Ej. Solo online"}
              className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
            />
          </label>

          <button
            type="submit"
            disabled={saving || releaseBlocked}
            className="min-h-[48px] w-full bg-crimson px-5 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? "Guardando…"
              : mode === "closed"
                ? "Bloquear este día (guarda al instante)"
                : "Liberar esta fecha"}
          </button>
        </form>
      )}
    </div>
  );
}
