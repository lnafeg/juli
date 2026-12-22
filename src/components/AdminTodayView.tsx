"use client";

import React, { useMemo } from "react";
import type { AdminBooking } from "./AdminDashboard";
import type { AdminException, AdminSessionType } from "./AdminScheduleTabs";
import type { AdminHostSettings } from "./AdminTravelCard";
import {
  BOOKING_STATUS_LABELS,
  formatDateTimeInZone,
  formatMoney,
  formatReadableDate,
  formatShortDate,
  formatTimeInZone,
  isPlaceholderText,
  todayStrInTz,
} from "@/lib/admin-labels";
import { formatShortZoneLabel } from "@/lib/timezone-label";

interface AdminTodayViewProps {
  hostSettings: AdminHostSettings;
  sessionTypes: AdminSessionType[];
  exceptions: AdminException[];
  bookings: AdminBooking[];
  notificationsConfigured: boolean;
  onBookingAction: (id: string, action: string) => Promise<void>;
  onNavigate: (tab: "agenda" | "bookings" | "clients" | "sessions" | "access") => void;
}

export function AdminTodayView({
  hostSettings,
  sessionTypes,
  exceptions,
  bookings,
  notificationsConfigured,
  onBookingAction,
  onNavigate,
}: AdminTodayViewProps) {
  const todayStr = useMemo(
    () => todayStrInTz(hostSettings.hostTimezone),
    [hostSettings.hostTimezone]
  );

  const sessionMap = useMemo(() => {
    const map = new Map<string, AdminSessionType>();
    for (const s of sessionTypes) map.set(s.id, s);
    return map;
  }, [sessionTypes]);

  const toReview = useMemo(
    () =>
      bookings
        .filter((b) => b.status === "manual_review" || b.status === "held")
        .sort((a, b) => a.slotStartUtc.localeCompare(b.slotStartUtc)),
    [bookings]
  );

  const nextConfirmed = useMemo(() => {
    const nowIso = new Date().toISOString();
    return (
      bookings
        .filter((b) => b.status === "confirmed" && b.slotStartUtc >= nowIso)
        .sort((a, b) => a.slotStartUtc.localeCompare(b.slotStartUtc))[0] ??
      bookings
        .filter((b) => b.status === "confirmed")
        .sort((a, b) => b.slotStartUtc.localeCompare(a.slotStartUtc))[0] ??
      null
    );
  }, [bookings]);

  const upcomingOpenDates = useMemo(
    () =>
      exceptions
        .filter((ex) => ex.is_closed === 0 && ex.date_ar >= todayStr)
        .sort(
          (a, b) =>
            a.date_ar.localeCompare(b.date_ar) ||
            (a.start_time_ar || "").localeCompare(b.start_time_ar || "")
        )
        .slice(0, 6),
    [exceptions, todayStr]
  );

  const completedSessions = sessionTypes.filter(
    (s) =>
      !isPlaceholderText(s.description) &&
      (s.require_throne_tribute === 0 || !isPlaceholderText(s.throne_item_name))
  );
  const activeSessions = sessionTypes.filter((s) => s.is_active === 1);
  const hasReadySession = activeSessions.some(
    (s) =>
      !isPlaceholderText(s.description) &&
      (s.require_throne_tribute === 0 || !isPlaceholderText(s.throne_item_name))
  );
  const weeklyEnabled = Boolean(hostSettings.weeklyTemplatesEnabled);

  return (
    <div className="mt-8 space-y-10">
      {/* Encabezado editorial del día */}
      <header className="border-b hairline-gold pb-6">
        <p className="text-sm text-gold">Hoy · {hostSettings.hostLocationLabel}</p>
        <h2 className="mt-1 font-display text-4xl font-medium leading-tight text-ivory sm:text-5xl">
          {formatReadableDate(todayStr)}
        </h2>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm text-mist">
          <span>
            Horario fijo semanal:{" "}
            <strong className="font-medium text-ivory">
              {weeklyEnabled ? "encendido" : "apagado"}
            </strong>
          </span>
          <span>
            Sesiones listas:{" "}
            <strong className="font-medium text-ivory">
              {completedSessions.length} de {sessionTypes.length}
            </strong>
          </span>
          <span>
            {notificationsConfigured
              ? "Avisos automáticos: activos"
              : "Avisos automáticos no configurados: revisá las reservas en este panel"}
          </span>
        </div>
      </header>

      {/* Puesta en marcha guiada (solo si falta completar pasos) */}
      {(!hasReadySession || upcomingOpenDates.length === 0) && (
        <section
          aria-labelledby="setup-heading"
          className="border-l-2 border-gold bg-surface/60 px-5 py-4"
        >
          <h3 id="setup-heading" className="font-display text-2xl text-ivory">
            Puesta en marcha de tu agenda
          </h3>
          <ol className="mt-3 space-y-3 text-sm text-mist">
            <li className="flex flex-wrap items-center justify-between gap-3">
              <span>
                1. Completá los datos reales de al menos una sesión{" "}
                <strong className="text-ivory">
                  ({completedSessions.length > 0 ? "listo" : "pendiente"})
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate("sessions")}
                className="min-h-[44px] border-b border-gold px-2 text-sm text-gold hover:text-ivory"
              >
                Ir a Sesiones y tributo
              </button>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-3">
              <span>
                2. Activá esa sesión para que pueda publicarse{" "}
                <strong className="text-ivory">
                  ({hasReadySession ? "listo" : "pendiente"})
                </strong>
              </span>
              {!hasReadySession && (
                <button
                  type="button"
                  onClick={() => onNavigate("sessions")}
                  className="min-h-[44px] border-b border-gold px-2 text-sm text-gold hover:text-ivory"
                >
                  Revisar sesiones
                </button>
              )}
            </li>
            <li className="flex flex-wrap items-center justify-between gap-3">
              <span>
                3. Recién después liberá fechas concretas en tu calendario{" "}
                <strong className="text-ivory">
                  ({upcomingOpenDates.length > 0 ? `${upcomingOpenDates.length} abierta(s)` : "pendiente"})
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate("agenda")}
                className="min-h-[44px] border-b border-gold px-2 text-sm text-gold hover:text-ivory"
              >
                Abrir Agenda
              </button>
            </li>
          </ol>
        </section>
      )}

      {/* Tres bloques editoriales separados por filetes finos */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* 1. Para revisar */}
        <section
          aria-labelledby="today-review-title"
          className="border-t hairline-gold pt-5 lg:col-span-5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="today-review-title" className="font-display text-3xl text-ivory">
              Para revisar
            </h3>
            <span className="text-sm tabular-nums text-gold">
              {toReview.length} pendiente{toReview.length === 1 ? "" : "s"}
            </span>
          </div>

          {toReview.length === 0 ? (
            <p className="mt-4 text-sm leading-relaxed text-mist">
              No tenés pagos ni reservas esperando revisión manual ahora mismo.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-white/10">
              {toReview.slice(0, 5).map((b) => (
                <li key={b.id} className="space-y-3 py-4">
                  <div className="space-y-1">
                    <p className="text-base font-medium text-ivory">
                      {b.expectedItemName || sessionMap.get(b.sessionTypeId)?.title || "Sesión"}
                    </p>
                    <p className="text-sm text-mist tabular-nums">
                      {formatDateTimeInZone(b.slotStartUtc, hostSettings.hostTimezone)} ·{" "}
                      {formatMoney(b.expectedAmountMinor, b.expectedCurrency)} ·{" "}
                      {BOOKING_STATUS_LABELS[b.status] || b.status}
                    </p>
                    {b.manualReviewReason && (
                      <p className="text-sm text-[#fca5a5]">{b.manualReviewReason}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onBookingAction(b.id, "approve")}
                      className="min-h-[44px] bg-crimson px-5 text-sm font-medium text-white hover:bg-[#dc1e63]"
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookingAction(b.id, "reject")}
                      className="min-h-[44px] border border-[#f87171]/60 px-4 text-sm text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                    >
                      Rechazar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {toReview.length > 5 && (
            <button
              type="button"
              onClick={() => onNavigate("bookings")}
              className="mt-3 min-h-[44px] text-sm text-gold hover:underline"
            >
              Ver todas las reservas ({toReview.length})
            </button>
          )}
        </section>

        {/* 2. Tu próxima sesión */}
        <section
          aria-labelledby="today-next-title"
          className="border-t hairline-gold pt-5 lg:col-span-4"
        >
          <h3 id="today-next-title" className="font-display text-3xl text-ivory">
            Tu próxima sesión
          </h3>

          {!nextConfirmed ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm leading-relaxed text-mist">
                Todavía no hay sesiones confirmadas en agenda. Cuando entre un pago verificado o
                anotes un cliente manual, vas a ver tu próxima cita acá.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("clients")}
                className="min-h-[44px] border-b border-gold px-1 text-sm text-gold hover:text-ivory"
              >
                Registrar cliente manual
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="font-display text-5xl tabular-nums text-ivory">
                {formatTimeInZone(nextConfirmed.slotStartUtc, hostSettings.hostTimezone)}
              </p>
              <p className="text-sm text-gold">
                {formatReadableDate(nextConfirmed.slotDateAr)} · {hostSettings.hostLocationLabel}
              </p>
              <p className="text-base text-ivory">
                {sessionMap.get(nextConfirmed.sessionTypeId)?.title ||
                  nextConfirmed.expectedItemName}
              </p>
              <p className="text-sm text-mist">
                {nextConfirmed.paymentSource === "manual_admin"
                  ? "Pago anotado manualmente"
                  : "Pago verificado en Throne"}
                {nextConfirmed.throneGifterUsername
                  ? ` · ${nextConfirmed.throneGifterUsername}`
                  : ""}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onBookingAction(nextConfirmed.id, "complete")}
                  className="min-h-[44px] border hairline-gold px-4 text-sm text-gold hover:bg-elevated"
                >
                  Marcar completada
                </button>
                <button
                  type="button"
                  onClick={() => onBookingAction(nextConfirmed.id, "no_show")}
                  className="min-h-[44px] border hairline-subtle px-4 text-sm text-mist hover:text-ivory"
                >
                  No se presentó
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 3. Fechas liberadas */}
        <section
          aria-labelledby="today-dates-title"
          className="border-t hairline-gold pt-5 lg:col-span-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="today-dates-title" className="font-display text-3xl text-ivory">
              Fechas liberadas
            </h3>
          </div>

          {upcomingOpenDates.length === 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm leading-relaxed text-mist">
                No liberaste fechas próximas todavía.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("agenda")}
                className="min-h-[44px] bg-crimson px-5 text-sm font-medium text-white hover:bg-[#dc1e63]"
              >
                Liberar fecha en Agenda
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <ul className="divide-y divide-white/10">
                {upcomingOpenDates.map((ex) => {
                  const zoneLabel =
                    ex.host_location_label ||
                    formatShortZoneLabel(ex.host_timezone || hostSettings.hostTimezone);
                  return (
                    <li key={ex.id} className="py-3 text-sm">
                      <p className="font-medium text-ivory">
                        {formatShortDate(ex.date_ar)}
                      </p>
                      <p className="text-mist tabular-nums">
                        {zoneLabel} · {ex.start_time_ar}–{ex.end_time_ar}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate("agenda")}
                className="min-h-[44px] border-b border-gold px-1 text-sm text-gold hover:text-ivory"
              >
                Gestionar en Agenda
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
