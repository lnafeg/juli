"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { formatConvertedEstimate, useTributeCurrency } from "@/lib/currency-client";
import type { PublicSlotDTO } from "@/server/types";
import { BookingEmptyState } from "./BookingEmptyState";
import { BookingHoldPanel, type ActiveHoldDTO } from "./BookingHoldPanel";
import { TurnstileWidget } from "./TurnstileWidget";

interface SessionTypeItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  durationMinutes: number;
  bufferMinutes: number;
  minNoticeHours: number;
  defaultCapacity: number;
  throneItemName: string;
  throneItemUrl: string;
  expectedAmountMinor: number;
  expectedCurrency: string;
}

interface AvailabilityPayload {
  weekStartAr: string;
  weekEndAr: string;
  minWeekStartAr?: string;
  maxWeekStartAr?: string;
  maxWeeksAhead?: number;
  argentinaTimezone: string;
  hostTimezone?: string;
  hostLocationLabel?: string;
  travelNotice?: string;
  sessionTypes: SessionTypeItem[];
  days: Array<{
    dateAr: string;
    hostTimezone?: string;
    hostLocationLabel?: string;
    slots: PublicSlotDTO[];
  }>;
}

function shiftDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate()
  ).padStart(2, "0")}`;
}

function formatDayHeader(dateAr: string): string {
  const [y, m, d] = dateAr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

function formatLocalTime(utcIso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: tz,
    }).format(new Date(utcIso));
  } catch {
    return utcIso.slice(11, 16);
  }
}

function formatAmount(minor: number, currency: string): string {
  const major = minor / 100;
  const formatted = major.toFixed(major % 1 === 0 ? 0 : 2).replace(".", ",");
  return currency.toUpperCase() === "EUR"
    ? `${formatted} €`
    : `${formatted} ${currency.toUpperCase()}`;
}

export function BookingCalendar() {
  const [visitorTz, setVisitorTz] = useState("America/Argentina/Buenos_Aires");
  const [weekStart, setWeekStart] = useState("");
  const [selectedTypeId, setSelectedTypeId] = useState("");
  const [data, setData] = useState<AvailabilityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<PublicSlotDTO | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hold, setHold] = useState<ActiveHoldDTO | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  const { currency, rates } = useTributeCurrency(30.85);

  useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setVisitorTz(detected);
    } catch {
      // Keep default ART
    }
  }, []);

  const fetchAvailability = useCallback(async (targetWeek: string, typeId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (targetWeek) params.set("weekStart", targetWeek);
      if (typeId) params.set("sessionTypeId", typeId);
      const res = await fetch(`/api/availability?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as AvailabilityPayload;
      setData(json);
      if (!targetWeek) setWeekStart(json.weekStartAr);
      if (!typeId && json.sessionTypes[0]) setSelectedTypeId(json.sessionTypes[0].id);
    } catch {
      setLoadError(
        "La agenda interactiva requiere el runtime de Cloudflare Pages Functions + D1. En local ejecutá Wrangler Pages dev con las migraciones aplicadas."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailability(weekStart, selectedTypeId);
  }, [fetchAvailability, weekStart, selectedTypeId]);

  useEffect(() => {
    if (!hold) return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((Date.parse(hold.holdExpiresAt) - Date.now()) / 1000));
      setRemainingSec(diff);
      if (diff === 0 && hold.status === "held") {
        setHold((prev) => (prev ? { ...prev, status: "expired" } : prev));
      }
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);

    const poll = window.setInterval(async () => {
      if (hold.status === "confirmed" || hold.status === "expired") return;
      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(hold.id)}`, {
          headers: { "X-Booking-Token": hold.statusToken },
        });
        if (!res.ok) return;
        const body = (await res.json()) as { ok?: boolean; booking?: { status: string } };
        if (body.ok && body.booking && body.booking.status !== hold.status) {
          setHold((prev) => (prev ? { ...prev, status: body.booking!.status } : prev));
          fetchAvailability(weekStart, selectedTypeId);
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 8000);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(poll);
    };
  }, [hold, fetchAvailability, weekStart, selectedTypeId]);

  const activeType = useMemo(
    () => data?.sessionTypes.find((st) => st.id === selectedTypeId) ?? data?.sessionTypes[0] ?? null,
    [data, selectedTypeId]
  );

  const handleReserve = async () => {
    if (!selectedSlot || !activeType || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionTypeId: activeType.id,
          slotStartUtc: selectedSlot.startUtc,
          visitorTimezone: visitorTz,
          turnstileToken,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; booking?: ActiveHoldDTO; error?: string };
      if (!res.ok || !json.ok || !json.booking) {
        setSubmitError(json.error || "No se pudo apartar la franja. Probá otro horario.");
        return;
      }
      setHold(json.booking);
      setSelectedSlot(null);
      fetchAvailability(weekStart, selectedTypeId);
    } catch {
      setSubmitError("Error de conexión al apartar la franja. Reintentá.");
    } finally {
      setSubmitting(false);
    }
  };

  const sessionEstimate =
    activeType && activeType.expectedCurrency.toUpperCase() === "EUR"
      ? formatConvertedEstimate(activeType.expectedAmountMinor / 100, currency, rates)
      : null;

  return (
    <section
      id="reservas"
      className="relative scroll-mt-20 border-t hairline-gold bg-surface/65 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-4 border-b hairline-subtle pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">
              Reservas con verificación automática en Throne
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl">
              Agenda de fechas disponibles
            </h2>
          </div>

          <div className="text-xs leading-relaxed text-mist sm:text-sm">
            <p>
              Tu zona horaria: <strong className="text-ivory">{visitorTz}</strong>
            </p>
            <p>
              Hora de Juli:{" "}
              <strong className="text-ivory">
                {data?.hostLocationLabel || "Argentina"} ({data?.hostTimezone || "America/Argentina/Buenos_Aires"})
              </strong>
            </p>
            {data?.travelNotice && (
              <p className="mt-1 border-l-2 border-gold pl-2.5 text-xs text-gold">
                {data.travelNotice}
              </p>
            )}
          </div>
        </div>

        {data && data.sessionTypes.length === 0 && !loading && !loadError && <BookingEmptyState />}

        {/* Selector de tipo de sesión */}
        {data && data.sessionTypes.length > 0 && (
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.sessionTypes.map((st) => {
              const isSelected = st.id === activeType?.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setSelectedTypeId(st.id);
                    setSelectedSlot(null);
                  }}
                  className={`border p-5 text-left transition-colors ${
                    isSelected
                      ? "border-gold bg-elevated text-ivory"
                      : "hairline-subtle bg-void/70 text-mist hover:border-ivory/35 hover:text-ivory"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-2xl font-medium text-ivory">{st.title}</span>
                    <span className="border hairline-gold px-2.5 py-1 text-xs font-semibold text-gold tabular-nums">
                      {st.durationMinutes} min · {formatAmount(st.expectedAmountMinor, st.expectedCurrency)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{st.description}</p>
                  {isSelected && sessionEstimate && (
                    <p className="mt-2 text-xs text-mist">
                      Aprox. {sessionEstimate} (referencial; Throne cobra el importe del artículo).
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {data && data.sessionTypes.length > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={
                  !weekStart ||
                  loading ||
                  Boolean(data.minWeekStartAr && weekStart <= data.minWeekStartAr)
                }
                onClick={() => weekStart && setWeekStart(shiftDateStr(weekStart, -7))}
                aria-label="Semana anterior"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border hairline-subtle bg-void text-ivory transition-colors hover:border-gold disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-sm font-medium text-ivory tabular-nums">
                {`${data.weekStartAr} — ${data.weekEndAr}`}
              </span>
              <button
                type="button"
                disabled={
                  !weekStart ||
                  loading ||
                  Boolean(data.maxWeekStartAr && weekStart >= data.maxWeekStartAr)
                }
                onClick={() => weekStart && setWeekStart(shiftDateStr(weekStart, 7))}
                aria-label="Semana siguiente"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border hairline-subtle bg-void text-ivory transition-colors hover:border-gold disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {data.maxWeeksAhead && (
                <span className="hidden text-xs text-mist sm:inline">
                  (hasta {data.maxWeeksAhead} semanas)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-mist">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-emerald-400" /> Libre
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-amber-400" /> Últimos cupos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-crimson-bright" /> Completo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-white/25" /> Cerrado
              </span>
            </div>
          </div>
        )}

        {loadError ? (
          <div className="mt-6 border hairline-gold bg-void p-6 text-sm leading-relaxed text-mist">
            {loadError}
          </div>
        ) : loading ? (
          <div className="mt-6 flex items-center gap-3 border hairline-subtle bg-void p-8 text-sm text-mist">
            <RefreshCw className="h-4 w-4 animate-spin text-gold" />
            <span>Cargando franjas disponibles...</span>
          </div>
        ) : data && data.sessionTypes.length > 0 ? (
          <>
            {data.days.every((d) => d.slots.length === 0) ? (
              <div className="mt-6 flex flex-col items-start justify-between gap-4 border hairline-subtle bg-void/85 p-6 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-xl text-ivory">
                    No hay fechas liberadas esta semana
                  </p>
                  <p className="mt-1 text-xs text-mist">
                    Juli va habilitando días puntuales según su agenda. Probá revisar la semana siguiente.
                  </p>
                </div>
                {data.maxWeekStartAr && weekStart < data.maxWeekStartAr && (
                  <button
                    type="button"
                    onClick={() => weekStart && setWeekStart(shiftDateStr(weekStart, 7))}
                    className="inline-flex min-h-[42px] items-center gap-1.5 border hairline-gold bg-surface px-4 text-xs font-semibold uppercase tracking-[0.12em] text-gold hover:bg-elevated"
                  >
                    <span>Ver semana siguiente</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : null}

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-7">
              {data.days.map((day) => {
                const dayZoneLabel =
                  day.hostLocationLabel && day.hostLocationLabel !== data.hostLocationLabel
                    ? day.hostLocationLabel
                    : null;
                return (
                  <div key={day.dateAr} className="flex flex-col border hairline-subtle bg-void/85 p-3.5">
                    <div className="flex items-center justify-between gap-1 border-b hairline-subtle pb-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold">
                        {formatDayHeader(day.dateAr)}
                      </p>
                      {dayZoneLabel && (
                        <span className="border hairline-gold/60 bg-surface px-1.5 py-0.5 text-[10px] text-gold">
                          {dayZoneLabel}
                        </span>
                      )}
                    </div>

                    {day.slots.length === 0 ? (
                      <p className="py-6 text-center text-xs text-mist">Sin horarios</p>
                    ) : (
                      <div className="mt-3 flex flex-col gap-2">
                        {day.slots.map((slot) => {
                          const canSelect = slot.status === "libre" || slot.status === "quedan_x";
                          const isChosen = selectedSlot?.startUtc === slot.startUtc;
                          const localTime = formatLocalTime(slot.startUtc, visitorTz);
                          const badge =
                            slot.status === "libre"
                              ? "Libre"
                              : slot.status === "quedan_x"
                                ? slot.remaining === 1
                                  ? "Último cupo"
                                  : `Quedan ${slot.remaining}`
                                : slot.status === "completo"
                                  ? "Completo"
                                  : "Cerrado";

                          const dotClass =
                            slot.status === "libre"
                              ? "bg-emerald-400"
                              : slot.status === "quedan_x"
                                ? "bg-amber-400"
                                : slot.status === "completo"
                                  ? "bg-crimson-bright"
                                  : "bg-white/25";

                          return (
                            <button
                              key={slot.startUtc}
                              type="button"
                              disabled={!canSelect}
                              onClick={() => {
                                setSelectedSlot(slot);
                                setSubmitError(null);
                              }}
                              className={`flex min-h-[58px] flex-col items-start justify-center border px-3 py-2 text-left transition-colors ${
                                isChosen
                                  ? "border-crimson-bright bg-crimson/20 text-ivory"
                                  : canSelect
                                    ? "hairline-subtle bg-surface text-ivory hover:border-gold"
                                    : "border-white/5 bg-void/40 text-mist/60 opacity-60 cursor-not-allowed"
                              }`}
                            >
                              <span className="flex w-full items-center justify-between gap-2 text-sm font-semibold tabular-nums">
                                <span>{localTime}</span>
                                <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
                              </span>
                              <span className="text-[11px] text-mist tabular-nums">
                                Juli {slot.startTimeAr} · {badge}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {selectedSlot && activeType && !hold && (
          <div className="mt-8 border hairline-gold bg-void p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
                  Apartado temporal (15 minutos)
                </p>
                <h3 className="mt-1 font-display text-2xl text-ivory sm:text-3xl">
                  {activeType.title} — {selectedSlot.dateAr}
                </h3>
                <p className="mt-2 text-sm text-mist">
                  Tu hora: <strong className="text-ivory">{formatLocalTime(selectedSlot.startUtc, visitorTz)}</strong>{" "}
                  ({visitorTz}) · Hora de Juli ({selectedSlot.hostLocationLabel || data?.hostLocationLabel || "Argentina"}):{" "}
                  <strong className="text-ivory">{selectedSlot.startTimeAr}</strong> · Duración:{" "}
                  <strong className="text-ivory">{activeType.durationMinutes} min</strong>
                </p>
              </div>
              <p className="border hairline-gold bg-surface px-4 py-2 text-sm font-semibold text-gold tabular-nums">
                {formatAmount(activeType.expectedAmountMinor, activeType.expectedCurrency)}
              </p>
            </div>

            <div className="mt-5">
              <TurnstileWidget onToken={setTurnstileToken} />
            </div>

            {submitError && (
              <p role="alert" className="mt-4 border-l-2 border-crimson-bright bg-crimson/10 px-4 py-2.5 text-sm text-ivory">
                {submitError}
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleReserve}
                className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#dc1e63] disabled:opacity-60"
              >
                <Calendar className="h-4 w-4" />
                <span>{submitting ? "Apartando cupo..." : "Apartar cupo por 15 min"}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="inline-flex min-h-[48px] items-center border hairline-subtle px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-mist hover:text-ivory"
              >
                Cancelar selección
              </button>
            </div>
          </div>
        )}

        {hold && (
          <BookingHoldPanel
            hold={hold}
            remainingSec={remainingSec}
            onReset={() => setHold(null)}
          />
        )}
      </div>
    </section>
  );
}
