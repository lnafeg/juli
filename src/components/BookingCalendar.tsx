"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, RefreshCw } from "lucide-react";
import { LINKS } from "@/data/site";
import { formatConvertedEstimate, useTributeCurrency } from "@/lib/currency-client";
import { formatFriendlyTimezone } from "@/lib/timezone-label";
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

interface DayEntry {
  dateAr: string;
  hostTimezone?: string;
  hostLocationLabel?: string;
  slots: PublicSlotDTO[];
}

interface AvailabilityPayload {
  weekStartAr: string;
  weekEndAr: string;
  maxWeeksAhead?: number;
  maxDaysAhead?: number;
  argentinaTimezone: string;
  hostTimezone?: string;
  hostLocationLabel?: string;
  travelNotice?: string;
  sessionTypes: SessionTypeItem[];
  days: DayEntry[];
  upcomingDays?: DayEntry[];
}

function formatDayHeader(dateAr: string): string {
  const [y, m, d] = dateAr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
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
  const [selectedTypeId, setSelectedTypeId] = useState("");
  const [data, setData] = useState<AvailabilityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<PublicSlotDTO | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [needsInitialError, setNeedsInitialError] = useState(false);
  const [hold, setHold] = useState<ActiveHoldDTO | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [clientInitialPaid, setClientInitialPaid] = useState(false);

  const { currency, rates } = useTributeCurrency(30.85);

  useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setVisitorTz(detected);
    } catch {
      // Keep default Buenos Aires
    }
    fetch("/api/account/me", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { profile?: { initialPaid?: boolean } } | null) => {
        setClientInitialPaid(Boolean(json?.profile?.initialPaid));
      })
      .catch(() => {
        setClientInitialPaid(false);
      });
  }, []);

  const fetchAvailability = useCallback(async (typeId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (typeId) params.set("sessionTypeId", typeId);
      const res = await fetch(`/api/availability?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as AvailabilityPayload;
      setData(json);
      if (!typeId && json.sessionTypes[0]) setSelectedTypeId(json.sessionTypes[0].id);
    } catch {
      setLoadError(
        "No se pudo cargar la agenda en este momento. Probá recargar en unos segundos."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailability(selectedTypeId);
  }, [fetchAvailability, selectedTypeId]);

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
          fetchAvailability(selectedTypeId);
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 8000);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(poll);
    };
  }, [hold, fetchAvailability, selectedTypeId]);

  const activeType = useMemo(
    () => data?.sessionTypes.find((st) => st.id === selectedTypeId) ?? data?.sessionTypes[0] ?? null,
    [data, selectedTypeId]
  );

  const visibleDays = useMemo(() => {
    if (!data) return [];
    const list = data.upcomingDays ?? data.days.filter((d) => d.slots.some((s) => s.status !== "cerrado"));
    return list;
  }, [data]);

  const handleReserve = async () => {
    if (!selectedSlot || !activeType || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setNeedsInitialError(false);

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
      const json = (await res.json()) as {
        ok?: boolean;
        booking?: ActiveHoldDTO;
        code?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.booking) {
        if (json.code === "initial_required") setNeedsInitialError(true);
        setSubmitError(json.error || "No se pudo apartar la franja. Probá otro horario.");
        return;
      }
      setHold(json.booking);
      setSelectedSlot(null);
      fetchAvailability(selectedTypeId);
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

  const friendlyVisitorTz = formatFriendlyTimezone(visitorTz);
  const friendlyHostTz = formatFriendlyTimezone(data?.hostTimezone || "America/Argentina/Buenos_Aires");
  const hostZoneDisplay = (() => {
    const label = data?.hostLocationLabel?.trim() || "";
    const parts = friendlyHostTz.split(" · ");
    const formattedTz = parts.length === 2 ? `${parts[1]}, ${parts[0]}` : friendlyHostTz;
    if (!label || friendlyHostTz.toLowerCase().includes(label.toLowerCase())) {
      return formattedTz;
    }
    return `${label} (${formattedTz})`;
  })();
  const horizonDays = data?.maxDaysAhead ?? (data?.maxWeeksAhead ? data.maxWeeksAhead * 7 : 56);

  return (
    <section
      id="reservas"
      className="relative scroll-mt-20 border-t hairline-gold bg-surface/65 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-4 border-b hairline-subtle pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">
              Fechas que abro
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl">
              Próximas fechas
            </h2>
            <p className="mt-2 text-xs text-mist">
              {`Solo muestro los días que abro en los próximos ${horizonDays} días.`}
            </p>
          </div>

          <div className="text-xs leading-relaxed text-mist sm:text-sm">
            <p>
              Tu hora local: <strong className="text-ivory">{friendlyVisitorTz}</strong>
            </p>
            <p>
              {"Mi zona: "}
              <strong className="text-ivory">{hostZoneDisplay}</strong>
            </p>
            {data?.travelNotice && (
              <p className="mt-1 border-l-2 border-gold pl-2.5 text-xs text-gold">
                {data.travelNotice}
              </p>
            )}
          </div>
        </div>

        {clientInitialPaid && (
          <div className="mt-6 border border-gold bg-elevated px-4 py-3 text-xs leading-relaxed text-ivory">
            <strong className="text-gold">Ya pagaste el In1tial.</strong> Podés elegir cualquier
            fecha abierta sin volver a pagarlo (solo se cobra el artículo propio de la sesión si
            tiene tarifa).
          </div>
        )}

        {data && data.sessionTypes.length === 0 && !loading && !loadError && <BookingEmptyState />}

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
                      Turno ~{st.durationMinutes} min · {formatAmount(st.expectedAmountMinor, st.expectedCurrency)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-mist">{st.description}</p>
                  {isSelected && sessionEstimate && (
                    <p className="mt-2 text-xs text-mist">
                      Aprox. {sessionEstimate} (el cobro final lo procesa Throne).
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {data && data.sessionTypes.length > 0 && visibleDays.length > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-mist">
            <p className="text-ivory">
              {visibleDays.length} {visibleDays.length === 1 ? "fecha abierta" : "fechas abiertas"}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-emerald-400" /> Libre
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-amber-400" /> Últimos cupos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-crimson-bright" /> Completo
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
            <span>Cargando próximas fechas disponibles...</span>
          </div>
        ) : data && data.sessionTypes.length > 0 ? (
          visibleDays.length === 0 ? (
            <div className="mt-8 border hairline-subtle bg-void/85 p-8 text-center">
              <p className="font-display text-2xl text-ivory">
                Ahora mismo no tengo fechas abiertas
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-mist">
                Cuando abra, aparecerán acá.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleDays.map((day) => {
                const openSlots = day.slots.filter((s) => s.status !== "cerrado");
                const zoneLabel = day.hostLocationLabel || formatFriendlyTimezone(day.hostTimezone);
                return (
                  <div key={day.dateAr} className="flex flex-col border hairline-subtle bg-void/85 p-5">
                    <div className="flex items-start justify-between gap-2 border-b hairline-subtle pb-3">
                      <p className="font-display text-xl capitalize text-ivory">
                        {formatDayHeader(day.dateAr)}
                      </p>
                      <span className="shrink-0 border hairline-gold/60 bg-surface px-2 py-0.5 text-[11px] text-gold">
                        {zoneLabel}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      {openSlots.map((slot) => {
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
                              : "Completo";

                        const dotClass =
                          slot.status === "libre"
                            ? "bg-emerald-400"
                            : slot.status === "quedan_x"
                              ? "bg-amber-400"
                              : "bg-crimson-bright";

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
                              Mi hora {slot.startTimeAr} · {badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : null}

        {selectedSlot && activeType && !hold && (
          <div className="mt-8 border hairline-gold bg-void p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
                  Apartado temporal (15 minutos)
                </p>
                <h3 className="mt-1 font-display text-2xl capitalize text-ivory sm:text-3xl">
                  {activeType.title} — {formatDayHeader(selectedSlot.dateAr)}
                </h3>
                <p className="mt-2 text-sm text-mist">
                  Tu hora:{" "}
                  <strong className="text-ivory">{formatLocalTime(selectedSlot.startUtc, visitorTz)}</strong>{" "}
                  ({friendlyVisitorTz}) · Mi hora (
                  {selectedSlot.hostLocationLabel || data?.hostLocationLabel || friendlyHostTz}):{" "}
                  <strong className="text-ivory">{selectedSlot.startTimeAr}</strong> · Duración:{" "}
                  <strong className="text-ivory">flexible (yo decido; turno ~{activeType.durationMinutes} min)</strong>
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
              <div role="alert" className="mt-4 space-y-2 border-l-2 border-crimson-bright bg-crimson/10 px-4 py-2.5 text-sm text-ivory">
                <p>{submitError}</p>
                {needsInitialError && (
                  <a
                    href={LINKS.throneInitial}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center bg-crimson px-4 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63]"
                  >
                    Tributar In1tial (30,85 €) en Throne
                  </a>
                )}
              </div>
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
