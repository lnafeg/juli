"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Globe,
  Minus,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import type { AdminBooking } from "./AdminDashboard";
import type {
  AdminException,
  AdminSessionType,
  AdminTemplate,
} from "./AdminScheduleTabs";
import { AdminTravelCard, type AdminHostSettings } from "./AdminTravelCard";
import { TimezoneSelect } from "./TimezoneSelect";
import { formatFriendlyTimezone } from "@/lib/timezone-label";

export type { AdminHostSettings };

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
  { label: "Mañana", start: "10:00", end: "13:00" },
  { label: "Tarde", start: "15:00", end: "18:00" },
  { label: "Noche", start: "19:00", end: "22:00" },
] as const;

const ZONE_PRESETS = [
  { short: "Argentina", tz: "America/Argentina/Buenos_Aires" },
  { short: "España", tz: "Europe/Madrid" },
  { short: "Reino Unido", tz: "Europe/London" },
  { short: "México", tz: "America/Mexico_City" },
  { short: "EE.UU. Este", tz: "America/New_York" },
  { short: "Colombia", tz: "America/Bogota" },
  { short: "Chile", tz: "America/Santiago" },
  { short: "Uruguay", tz: "America/Montevideo" },
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function todayStrInTz(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatDateReadable(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function formatMonthTitle(year: number, monthIndex: number): string {
  const dt = new Date(Date.UTC(year, monthIndex, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("es-AR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function buildMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=Sun..6=Sat
  const offset = firstDow === 0 ? 6 : firstDow - 1; // Monday-first
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${pad2(monthIndex + 1)}-${pad2(d)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const STATUS_LABELS: Record<string, string> = {
  held: "Apartada (15 min)",
  confirmed: "Confirmada",
  manual_review: "Revisión manual",
  completed: "Completada",
  cancelled: "Cancelada",
  expired: "Expirada",
  no_show: "No-show",
};

function formatSlotTimeInTz(utcIso: string, tz: string): string {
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

interface AdminVisualScheduleProps {
  hostSettings: AdminHostSettings;
  sessionTypes: AdminSessionType[];
  templates: AdminTemplate[];
  exceptions: AdminException[];
  bookings: AdminBooking[];
  onBookingAction: (id: string, action: string) => Promise<void>;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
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
}: AdminVisualScheduleProps) {
  const todayStr = useMemo(
    () => todayStrInTz(hostSettings.hostTimezone),
    [hostSettings.hostTimezone]
  );
  const [viewYear, setViewYear] = useState(() => Number(todayStr.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(todayStr.slice(5, 7)) - 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [selectedTypeId, setSelectedTypeId] = useState(
    () => sessionTypes.find((s) => s.is_active === 1)?.id ?? sessionTypes[0]?.id ?? ""
  );
  const [mode, setMode] = useState<"open" | "closed">("open");
  const [exStart, setExStart] = useState("18:00");
  const [exEnd, setExEnd] = useState("21:00");
  const [exCap, setExCap] = useState(1);
  const [exTz, setExTz] = useState(hostSettings.hostTimezone);
  const [exLocation, setExLocation] = useState(hostSettings.hostLocationLabel);
  const [exReason, setExReason] = useState("");
  const [saving, setSaving] = useState(false);

  // Weekly recurring template controls (optional fallback inside collapsed section)
  const [addingDow, setAddingDow] = useState<number | null>(null);
  const [newStart, setNewStart] = useState("18:00");
  const [newEnd, setNewEnd] = useState("21:00");
  const [newCapacity, setNewCapacity] = useState(1);

  useEffect(() => {
    if (!selectedTypeId && sessionTypes.length > 0) {
      setSelectedTypeId(sessionTypes.find((s) => s.is_active === 1)?.id ?? sessionTypes[0].id);
    }
  }, [selectedTypeId, sessionTypes]);

  useEffect(() => {
    setExTz(hostSettings.hostTimezone);
    setExLocation(hostSettings.hostLocationLabel);
  }, [hostSettings.hostTimezone, hostSettings.hostLocationLabel]);

  const activeSession = sessionTypes.find((s) => s.id === selectedTypeId) ?? sessionTypes[0] ?? null;

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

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

  const selectedDateExceptions = useMemo(
    () => exceptionsByDate.get(selectedDate) ?? [],
    [exceptionsByDate, selectedDate]
  );

  const selectedDateBookings = useMemo(
    () => bookingsByDate.get(selectedDate) ?? [],
    [bookingsByDate, selectedDate]
  );

  const selectedActiveBookingsCount = useMemo(
    () =>
      selectedDateBookings.filter(
        (b) => b.status === "confirmed" || b.status === "held" || b.status === "manual_review"
      ).length,
    [selectedDateBookings]
  );

  const selectedDayTz = useMemo(() => {
    const firstOpen = selectedDateExceptions.find((e) => e.is_closed === 0 && e.host_timezone);
    return firstOpen?.host_timezone || hostSettings.hostTimezone;
  }, [selectedDateExceptions, hostSettings.hostTimezone]);

  const upcomingOpenDates = useMemo(
    () =>
      exceptions
        .filter((ex) => ex.is_closed === 0 && ex.date_ar >= todayStr)
        .sort((a, b) => a.date_ar.localeCompare(b.date_ar) || (a.start_time_ar || "").localeCompare(b.start_time_ar || "")),
    [exceptions, todayStr]
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  };

  const handleSaveDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) return;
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
          hostLocationLabel: isClosed ? null : exLocation,
          reason: exReason || (isClosed ? "Día cerrado" : null),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      onFeedback(
        json.ok
          ? isClosed
            ? `Día ${selectedDate} bloqueado.`
            : `Fecha ${selectedDate} liberada (${exStart}–${exEnd}, ${exLocation}).`
          : json.error || "Error al guardar la fecha."
      );
      if (json.ok) {
        setExReason("");
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteException = async (id: string) => {
    const res = await fetch(`/api/admin/exceptions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onFeedback("Fecha quitada de la agenda.");
      await onRefresh();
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
    onFeedback(json.ok ? "Franja recurrente agregada." : json.error || "Error al agregar horario.");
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
      onFeedback(`Cupo actualizado a ${nextCap} persona(s).`);
      await onRefresh();
    }
  };

  const handleDeleteInterval = async (id: string) => {
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      onFeedback("Franja recurrente eliminada.");
      await onRefresh();
    }
  };

  return (
    <div className="mt-6 space-y-8">
      {/* Agenda mensual interactiva por fechas concretas */}
      <section className="border hairline-gold bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b hairline-subtle pb-4">
          <div>
            <h2 className="font-display text-2xl text-ivory sm:text-3xl">
              Liberar días en tu agenda
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-mist">
              Tocá cualquier fecha del calendario (mañana, la próxima semana o dentro de un mes) para
              abrir horarios concretos y elegir en qué zona vas a estar ese día.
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

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Calendario mensual */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between gap-2 pb-3">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Mes anterior"
                className="inline-flex h-10 w-10 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-display text-xl capitalize text-ivory">
                {formatMonthTitle(viewYear, viewMonth)}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Mes siguiente"
                className="inline-flex h-10 w-10 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wider text-mist">
              {WEEK_DAYS_ORDERED.map((d) => (
                <div key={d.dow} className="py-1">
                  {d.short}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {monthCells.map((dateStr, idx) => {
                if (!dateStr) return <div key={`empty-${idx}`} className="min-h-[56px]" />;

                const dayNum = Number(dateStr.slice(8, 10));
                const list = exceptionsByDate.get(dateStr) ?? [];
                const dayBookings = bookingsByDate.get(dateStr) ?? [];
                const activeBookings = dayBookings.filter(
                  (b) => b.status === "confirmed" || b.status === "held" || b.status === "manual_review" || b.status === "completed"
                );
                const reviewCount = dayBookings.filter((b) => b.status === "manual_review").length;
                const openCount = list.filter((e) => e.is_closed === 0).length;
                const closedCount = list.filter((e) => e.is_closed === 1).length;
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === todayStr;
                const isPast = dateStr < todayStr;
                const firstOpenLoc = list.find((e) => e.is_closed === 0 && e.host_location_label)?.host_location_label;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className={`flex min-h-[68px] flex-col items-start justify-between border p-1.5 text-left transition-colors sm:p-2 ${
                      isSelected
                        ? "border-gold bg-elevated text-ivory"
                        : reviewCount > 0
                          ? "border-crimson-bright/70 bg-crimson/15 text-ivory hover:border-gold"
                          : activeBookings.length > 0
                            ? "border-gold/55 bg-gold/10 text-ivory hover:border-gold"
                            : openCount > 0
                              ? "border-emerald-500/45 bg-emerald-950/20 text-ivory hover:border-gold"
                              : closedCount > 0
                                ? "border-crimson-bright/40 bg-crimson/10 text-mist hover:border-gold"
                                : isPast
                                  ? "border-white/5 bg-void/40 text-mist/45 hover:border-white/20"
                                  : "hairline-subtle bg-void/80 text-ivory hover:border-gold/60"
                    }`}
                  >
                    <span className="flex w-full items-center justify-between text-xs font-semibold tabular-nums">
                      <span>{dayNum}</span>
                      {isToday && (
                        <span className="text-[9px] uppercase tracking-wider text-gold">Hoy</span>
                      )}
                    </span>

                    <div className="flex w-full flex-col gap-0.5">
                      {reviewCount > 0 ? (
                        <span className="truncate text-[10px] font-semibold text-crimson-bright">
                          {reviewCount} rev. manual
                        </span>
                      ) : activeBookings.length > 0 ? (
                        <span className="truncate text-[10px] font-semibold text-gold">
                          {activeBookings.length} reserva{activeBookings.length === 1 ? "" : "s"}
                        </span>
                      ) : null}
                      {openCount > 0 && (
                        <span className="truncate text-[10px] font-medium text-emerald-300">
                          {openCount} franja{openCount === 1 ? "" : "s"}
                        </span>
                      )}
                      {firstOpenLoc && (
                        <span className="hidden truncate text-[9px] text-gold/85 sm:inline">
                          {firstOpenLoc}
                        </span>
                      )}
                      {closedCount > 0 && openCount === 0 && activeBookings.length === 0 && (
                        <span className="text-[10px] text-crimson-bright">Cerrado</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-mist">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-emerald-400 bg-emerald-950/40" />
                Día liberado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-gold/80 bg-gold/20" />
                Con reservas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-crimson-bright/80 bg-crimson/25" />
                Revisión / Cerrado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-gold bg-elevated" />
                Seleccionado
              </span>
            </div>
          </div>

          {/* Editor del día seleccionado */}
          <div className="space-y-4 border hairline-subtle bg-void/90 p-5 lg:col-span-5">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-gold">Fecha seleccionada</p>
              <h3 className="mt-0.5 font-display text-xl capitalize text-ivory">
                {formatDateReadable(selectedDate)}
              </h3>
            </div>

            {/* Registros / reservas del día seleccionado */}
            <div className="space-y-2 border-b hairline-subtle pb-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ivory">
                  Registros en esta fecha ({selectedDateBookings.length})
                </p>
              </div>
              {selectedDateBookings.length === 0 ? (
                <p className="text-xs text-mist">Todavía nadie se apuntó en esta fecha.</p>
              ) : (
                <div className="space-y-2">
                  {selectedDateBookings.map((b) => (
                    <div
                      key={b.id}
                      className="space-y-2 border hairline-gold/50 bg-surface p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-ivory tabular-nums">
                          {formatSlotTimeInTz(b.slotStartUtc, selectedDayTz)} · {b.expectedItemName}
                        </span>
                        <span
                          className={`border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            b.status === "manual_review"
                              ? "border-crimson-bright text-crimson-bright"
                              : b.status === "confirmed" || b.status === "completed"
                                ? "border-emerald-500/60 text-emerald-300"
                                : "hairline-gold text-gold"
                          }`}
                        >
                          {STATUS_LABELS[b.status] || b.status}
                        </span>
                      </div>

                      <p className="text-[11px] text-mist">
                        {(b.expectedAmountMinor / 100).toFixed(2)} {b.expectedCurrency}
                        {b.throneGifterUsername ? ` · ${b.throneGifterUsername}` : ""}
                        {b.codeHint ? ` · Cód. ··${b.codeHint}` : ""}
                      </p>

                      {b.manualReviewReason && (
                        <p className="text-[11px] text-crimson-bright">
                          Revisión: {b.manualReviewReason}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(b.status === "manual_review" || b.status === "held") && (
                          <button
                            type="button"
                            onClick={() => onBookingAction(b.id, "approve")}
                            className="min-h-[30px] bg-crimson px-2.5 text-[11px] font-semibold text-white hover:bg-[#dc1e63]"
                          >
                            Aprobar
                          </button>
                        )}
                        {b.status !== "cancelled" && b.status !== "completed" && b.status !== "expired" && (
                          <button
                            type="button"
                            onClick={() => onBookingAction(b.id, "reject")}
                            className="min-h-[30px] border hairline-subtle px-2.5 text-[11px] text-mist hover:text-ivory"
                          >
                            Cancelar
                          </button>
                        )}
                        {b.status === "confirmed" && (
                          <>
                            <button
                              type="button"
                              onClick={() => onBookingAction(b.id, "complete")}
                              className="min-h-[30px] border hairline-gold px-2.5 text-[11px] text-gold hover:bg-elevated"
                            >
                              Completada
                            </button>
                            <button
                              type="button"
                              onClick={() => onBookingAction(b.id, "no_show")}
                              className="min-h-[30px] border hairline-subtle px-2.5 text-[11px] text-mist hover:text-ivory"
                            >
                              No-show
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Franjas existentes en ese día */}
            {selectedDateExceptions.length > 0 && (
              <div className="space-y-2 border-b hairline-subtle pb-4">
                <p className="text-xs font-medium text-mist">Ya cargado en esta fecha:</p>
                {selectedDateExceptions.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-start justify-between gap-2 border hairline-subtle bg-surface px-3 py-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-ivory tabular-nums">
                        {ex.is_closed
                          ? "Día bloqueado (sin reservas)"
                          : `${ex.start_time_ar}–${ex.end_time_ar} · cupo ${ex.capacity_override ?? activeSession?.default_capacity ?? 1}`}
                      </p>
                      {!ex.is_closed && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-gold">
                          <Globe className="h-3 w-3" />
                          {ex.host_location_label || hostSettings.hostLocationLabel} ·{" "}
                          {formatFriendlyTimezone(ex.host_timezone || hostSettings.hostTimezone)}
                        </p>
                      )}
                      {ex.reason && <p className="text-[11px] text-mist">{ex.reason}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteException(ex.id)}
                      aria-label="Quitar esta franja"
                      className="p-1 text-mist hover:text-crimson-bright"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveDate} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("open")}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 border text-xs font-semibold ${
                    mode === "open"
                      ? "border-gold bg-elevated text-ivory"
                      : "hairline-subtle text-mist hover:text-ivory"
                  }`}
                >
                  <CalendarCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Liberar horario
                </button>
                <button
                  type="button"
                  onClick={() => setMode("closed")}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 border text-xs font-semibold ${
                    mode === "closed"
                      ? "border-crimson-bright bg-crimson/20 text-ivory"
                      : "hairline-subtle text-mist hover:text-ivory"
                  }`}
                >
                  <CalendarOff className="h-3.5 w-3.5 text-crimson-bright" />
                  Bloquear día
                </button>
              </div>

              {mode === "open" && (
                <>
                  <div>
                    <p className="text-[11px] text-mist">Atajos rápidos:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {QUICK_BLOCKS.map((b) => (
                        <button
                          key={b.label}
                          type="button"
                          onClick={() => {
                            setExStart(b.start);
                            setExEnd(b.end);
                          }}
                          className="border hairline-subtle bg-surface px-2.5 py-1 text-[11px] text-mist hover:border-gold hover:text-ivory"
                        >
                          {b.label} ({b.start}–{b.end})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[11px] text-mist">
                      Desde
                      <input
                        type="time"
                        required
                        value={exStart}
                        onChange={(e) => setExStart(e.target.value)}
                        className="mt-1 w-full min-h-[40px] border hairline-subtle bg-surface px-2 text-xs text-ivory"
                      />
                    </label>
                    <label className="text-[11px] text-mist">
                      Hasta
                      <input
                        type="time"
                        required
                        value={exEnd}
                        onChange={(e) => setExEnd(e.target.value)}
                        className="mt-1 w-full min-h-[40px] border hairline-subtle bg-surface px-2 text-xs text-ivory"
                      />
                    </label>
                    <label className="text-[11px] text-mist">
                      Cupo
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={exCap}
                        onChange={(e) => setExCap(Number(e.target.value))}
                        className="mt-1 w-full min-h-[40px] border hairline-subtle bg-surface px-2 text-xs text-ivory"
                      />
                    </label>
                  </div>

                  <div className="space-y-2 border-t hairline-subtle pt-3">
                    <p className="text-xs font-medium text-ivory">¿En qué zona vas a estar ese día?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {ZONE_PRESETS.map((preset) => {
                        const active = exTz === preset.tz && exLocation === preset.short;
                        return (
                          <button
                            key={preset.tz}
                            type="button"
                            onClick={() => {
                              setExTz(preset.tz);
                              setExLocation(preset.short);
                            }}
                            className={`border px-2.5 py-1 text-[11px] transition-colors ${
                              active
                                ? "border-gold bg-elevated font-semibold text-ivory"
                                : "hairline-subtle bg-surface text-mist hover:text-ivory"
                            }`}
                          >
                            {preset.short}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="text-[11px] text-mist">
                        Etiqueta visible
                        <input
                          value={exLocation}
                          onChange={(e) => setExLocation(e.target.value)}
                          placeholder="Ej. Argentina / España"
                          className="mt-1 w-full min-h-[38px] border hairline-subtle bg-surface px-2.5 text-xs text-ivory"
                        />
                      </label>
                      <label className="text-[11px] text-mist">
                        Zona horaria
                        <TimezoneSelect
                          value={exTz}
                          onChange={setExTz}
                          className="mt-1 w-full min-h-[38px] border hairline-subtle bg-surface px-2 text-xs text-ivory"
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}

              {mode === "closed" && selectedActiveBookingsCount > 0 && (
                <p className="border-l-2 border-crimson-bright bg-crimson/10 px-3 py-2 text-[11px] text-ivory">
                  Ojo: esta fecha ya tiene {selectedActiveBookingsCount} reserva(s) activa(s).
                  Bloquearla impide nuevas reservas, pero no cancela automáticamente las existentes.
                </p>
              )}

              <label className="block text-[11px] text-mist">
                Nota interna o motivo (opcional)
                <input
                  value={exReason}
                  onChange={(e) => setExReason(e.target.value)}
                  placeholder={mode === "closed" ? "Ej. Día libre / viaje" : "Ej. Solo online"}
                  className="mt-1 w-full min-h-[38px] border hairline-subtle bg-surface px-2.5 text-xs text-ivory"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
              >
                {saving
                  ? "Guardando..."
                  : mode === "closed"
                    ? "Bloquear este día"
                    : "Liberar esta fecha"}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Resumen de próximas fechas liberadas */}
      <section className="border hairline-subtle bg-surface p-6">
        <h3 className="font-display text-2xl text-ivory">Próximas fechas liberadas</h3>
        {upcomingOpenDates.length === 0 ? (
          <p className="mt-2 text-xs text-mist">
            Todavía no hay fechas puntuales liberadas. Seleccioná cualquier día en el calendario de
            arriba para abrir disponibilidad.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingOpenDates.map((ex) => (
              <div
                key={ex.id}
                className="flex items-start justify-between gap-2 border hairline-gold/50 bg-void px-3.5 py-3 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-ivory tabular-nums">
                    {ex.date_ar} · {ex.start_time_ar}–{ex.end_time_ar}
                  </p>
                  <p className="text-gold">
                    {ex.host_location_label || hostSettings.hostLocationLabel} · cupo{" "}
                    {ex.capacity_override ?? activeSession?.default_capacity ?? 1}
                  </p>
                  {ex.reason && <p className="text-mist">{ex.reason}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteException(ex.id)}
                  className="text-xs text-crimson-bright hover:underline"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Zona por defecto global */}
      <AdminTravelCard
        hostSettings={hostSettings}
        onFeedback={onFeedback}
        onRefresh={onRefresh}
      />

      {/* Plantillas semanales recurrentes (opcional y plegable) */}
      <details className="border hairline-subtle bg-surface p-5">
        <summary className="cursor-pointer font-display text-xl text-ivory">
          Opcional: horarios fijos que se repiten cada semana ({templates.length})
        </summary>
        <p className="mt-2 text-xs text-mist">
          Si algún día preferís dejar un horario fijo todas las semanas, podés gestionarlo acá. Las
          fechas puntuales que liberes arriba siempre tienen prioridad sobre estos horarios fijos.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {WEEK_DAYS_ORDERED.map((day) => {
            const dayTpls = templates.filter(
              (t) => t.session_type_id === activeSession?.id && t.day_of_week === day.dow
            );
            const isAddingHere = addingDow === day.dow;

            return (
              <div
                key={day.dow}
                className="flex flex-col justify-between border hairline-subtle bg-void/85 p-3"
              >
                <div>
                  <div className="flex items-center justify-between border-b hairline-subtle pb-1.5">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-gold">
                      {day.name}
                    </span>
                    <span className="text-[11px] text-mist">{dayTpls.length}</span>
                  </div>

                  {dayTpls.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-mist">Sin fijo</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {dayTpls.map((tpl) => {
                        const cap = tpl.capacity_override ?? activeSession?.default_capacity ?? 1;
                        return (
                          <div key={tpl.id} className="border hairline-gold/50 bg-surface p-2">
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
                            <div className="mt-1.5 flex items-center justify-between gap-1 border-t hairline-subtle pt-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] text-mist">
                                <Users className="h-3 w-3 text-gold" />
                                Cupo
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Restar 1 cupo"
                                  onClick={() => handleAdjustCapacity(tpl, -1)}
                                  className="flex h-6 w-6 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[1.25rem] text-center text-xs font-semibold text-ivory tabular-nums">
                                  {cap}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Sumar 1 cupo"
                                  onClick={() => handleAdjustCapacity(tpl, 1)}
                                  className="flex h-6 w-6 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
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

                <div className="mt-2 pt-1.5">
                  {isAddingHere ? (
                    <div className="space-y-2 border hairline-gold bg-surface p-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="time"
                          aria-label="Hora inicio franja"
                          value={newStart}
                          onChange={(e) => setNewStart(e.target.value)}
                          className="border hairline-subtle bg-void px-1.5 py-1 text-xs text-ivory"
                        />
                        <input
                          type="time"
                          aria-label="Hora fin franja"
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
                          className="flex-1 bg-crimson py-1 text-[11px] font-semibold text-white"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddingDow(null)}
                          className="border hairline-subtle px-2 py-1 text-[11px] text-mist"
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
                      className="w-full min-h-[34px] border border-dashed hairline-gold text-[11px] text-gold hover:bg-surface disabled:opacity-40"
                    >
                      + Agregar fijo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}
