"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { AdminBooking } from "./AdminDashboard";
import type { AdminException, AdminSessionType, AdminTemplate } from "./AdminScheduleTabs";
import type { AdminHostSettings } from "./AdminTravelCard";
import { AdminMonthCalendar } from "./AdminMonthCalendar";
import { AdminDateEditor } from "./AdminDateEditor";
import { AdminWeeklyFallback } from "./AdminWeeklyFallback";
import { formatShortDate, todayStrInTz } from "@/lib/admin-labels";
import { formatShortZoneLabel } from "@/lib/timezone-label";

export type { AdminHostSettings };

interface AdminVisualScheduleProps {
  hostSettings: AdminHostSettings;
  sessionTypes: AdminSessionType[];
  templates: AdminTemplate[];
  exceptions: AdminException[];
  bookings: AdminBooking[];
  onBookingAction: (id: string, action: string) => Promise<void>;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
  onGoToSessions: () => void;
  onGoToSettings?: () => void;
}

export function AdminVisualSchedule({
  hostSettings,
  sessionTypes,
  templates,
  exceptions,
  bookings,
  onBookingAction,
  onFeedback,
  onRefresh,
  onGoToSessions,
  onGoToSettings,
}: AdminVisualScheduleProps) {
  const todayStr = useMemo(
    () => todayStrInTz(hostSettings.hostTimezone),
    [hostSettings.hostTimezone]
  );
  const [viewYear, setViewYear] = useState(() => Number(todayStr.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(todayStr.slice(5, 7)) - 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const activeSessions = useMemo(
    () => sessionTypes.filter((s) => s.is_active === 1),
    [sessionTypes]
  );
  const [selectedTypeId, setSelectedTypeId] = useState(
    () => sessionTypes.find((s) => s.is_active === 1)?.id ?? ""
  );

  useEffect(() => {
    if (activeSessions.length === 0) {
      if (selectedTypeId) setSelectedTypeId("");
      return;
    }
    if (!activeSessions.some((s) => s.id === selectedTypeId)) {
      setSelectedTypeId(activeSessions[0].id);
    }
  }, [selectedTypeId, activeSessions]);

  const activeSession = activeSessions.find((s) => s.id === selectedTypeId) ?? activeSessions[0] ?? null;

  const exceptionsByDate = useMemo(() => {
    const map = new Map<string, AdminException[]>();
    for (const ex of exceptions) {
      const list = map.get(ex.date_ar) ?? [];
      list.push(ex);
      map.set(ex.date_ar, list);
    }
    return map;
  }, [exceptions]);

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, AdminBooking[]>();
    for (const b of bookings) {
      const list = map.get(b.slotDateAr) ?? [];
      list.push(b);
      map.set(b.slotDateAr, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.slotStartUtc.localeCompare(b.slotStartUtc));
    }
    return map;
  }, [bookings]);

  const upcomingOpenDates = useMemo(
    () =>
      exceptions
        .filter((ex) => ex.is_closed === 0 && ex.date_ar >= todayStr)
        .sort(
          (a, b) =>
            a.date_ar.localeCompare(b.date_ar) ||
            (a.start_time_ar || "").localeCompare(b.start_time_ar || "")
        ),
    [exceptions, todayStr]
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  };

  const handleSelectDate = (dateStr: string, syncMonth = false) => {
    setSelectedDate(dateStr);
    if (syncMonth) {
      setViewYear(Number(dateStr.slice(0, 4)));
      setViewMonth(Number(dateStr.slice(5, 7)) - 1);
    }
  };

  const handleDeleteException = async (id: string) => {
    const res = await fetch(`/api/admin/exceptions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onFeedback("Horario quitado de la agenda.");
      await onRefresh();
    } else {
      onFeedback("No se pudo quitar el horario.");
    }
  };

  return (
    <div className="mt-8 space-y-10">
      <section aria-labelledby="agenda-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b hairline-gold pb-4">
          <div>
            <h2 id="agenda-heading" className="font-display text-3xl text-ivory sm:text-4xl">
              Liberar días en tu agenda
            </h2>
            <p className="mt-1 text-sm text-mist">
              Tocá un día para abrir horario. Tu zona habitual ahora:{" "}
              <strong className="text-ivory">{hostSettings.hostLocationLabel}</strong>.{" "}
              {onGoToSettings && (
                <button
                  type="button"
                  onClick={onGoToSettings}
                  className="text-gold underline underline-offset-2 hover:text-ivory"
                >
                  Cambiar zona habitual
                </button>
              )}
            </p>
          </div>

          {activeSessions.length > 0 && activeSessions.length <= 4 ? (
            <div className="w-full sm:w-auto">
              <p className="mb-1.5 text-xs text-mist">Sesión activa para liberar</p>
              <div
                role="group"
                aria-label="Sesión activa para liberar"
                className="flex flex-wrap gap-2"
              >
                {activeSessions.map((st) => {
                  const active = selectedTypeId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedTypeId(st.id)}
                      className={`min-h-[44px] border px-3.5 text-left text-xs ${
                        active
                          ? "border-gold bg-elevated font-medium text-ivory"
                          : "hairline-subtle text-mist hover:text-ivory"
                      }`}
                    >
                      {st.title} · ~{st.duration_minutes} min
                    </button>
                  );
                })}
              </div>
            </div>
          ) : activeSessions.length > 4 ? (
            <label className="block w-full text-xs text-mist sm:w-auto sm:min-w-[300px]">
              Sesión activa para liberar
              <select
                value={selectedTypeId}
                onChange={(e) => setSelectedTypeId(e.target.value)}
                className="mt-1 block min-h-[44px] w-full border hairline-gold bg-void px-3 text-sm text-ivory"
              >
                {activeSessions.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.title} · ~{st.duration_minutes} min
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <button
              type="button"
              onClick={onGoToSessions}
              className="min-h-[44px] bg-crimson px-5 text-xs font-medium text-white hover:bg-[#dc1e63]"
            >
              Crear mi primera sesión
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <AdminMonthCalendar
              viewYear={viewYear}
              viewMonth={viewMonth}
              todayStr={todayStr}
              selectedDate={selectedDate}
              exceptionsByDate={exceptionsByDate}
              bookingsByDate={bookingsByDate}
              onShiftMonth={shiftMonth}
              onSelectDate={handleSelectDate}
            />
          </div>

          <div className="lg:col-span-5">
            <AdminDateEditor
              selectedDate={selectedDate}
              isPastDate={selectedDate < todayStr}
              hostSettings={hostSettings}
              activeSession={activeSession}
              selectedDateExceptions={exceptionsByDate.get(selectedDate) ?? []}
              selectedDateBookings={bookingsByDate.get(selectedDate) ?? []}
              onBookingAction={onBookingAction}
              onDeleteException={handleDeleteException}
              onFeedback={onFeedback}
              onRefresh={onRefresh}
              onGoToSessions={onGoToSessions}
            />
          </div>
        </div>
      </section>

      {/* Próximas fechas liberadas */}
      <section className="border-t hairline-subtle pt-6">
        <h3 className="font-display text-2xl text-ivory">Próximas fechas liberadas</h3>
        {upcomingOpenDates.length === 0 ? (
          <p className="mt-2 text-sm text-mist">
            Todavía no liberaste fechas puntuales. Elegí un día en el calendario para publicar tu
            próxima disponibilidad.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-white/10">
            {upcomingOpenDates.map((ex) => {
              const zone =
                ex.host_location_label ||
                formatShortZoneLabel(ex.host_timezone || hostSettings.hostTimezone);
              return (
                <li
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-ivory">
                      {formatShortDate(ex.date_ar)} ·{" "}
                      <span className="tabular-nums">
                        {ex.start_time_ar}–{ex.end_time_ar}
                      </span>
                    </p>
                    <p className="text-xs text-mist">
                      {zone} · {ex.capacity_override ?? activeSession?.default_capacity ?? 1}{" "}
                      persona(s) por horario
                      {ex.reason ? ` · ${ex.reason}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteException(ex.id)}
                    className="min-h-[44px] px-3 text-xs text-[#fca5a5] underline-offset-4 hover:underline"
                  >
                    Quitar
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="border-t hairline-subtle pt-4">
        <summary className="min-h-[44px] cursor-pointer py-2 text-sm text-mist hover:text-ivory">
          Avanzado: repetir un horario todas las semanas (
          {hostSettings.weeklyTemplatesEnabled ? "encendido" : "apagado"})
        </summary>
        <div className="mt-2">
          <AdminWeeklyFallback
            hostSettings={hostSettings}
            activeSession={activeSession}
            templates={templates}
            onFeedback={onFeedback}
            onRefresh={onRefresh}
          />
        </div>
      </details>
    </div>
  );
}
