"use client";

import React, { useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AdminBooking } from "./AdminDashboard";
import type { AdminException } from "./AdminScheduleTabs";
import { capitalizeFirst, formatReadableDate } from "@/lib/admin-labels";
import { formatShortZoneLabel } from "@/lib/timezone-label";

const WEEK_DAYS_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatMonthTitle(year: number, monthIndex: number): string {
  const dt = new Date(Date.UTC(year, monthIndex, 15, 12, 0, 0));
  return capitalizeFirst(
    new Intl.DateTimeFormat("es-AR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt)
  );
}

function buildMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const offset = firstDow === 0 ? 6 : firstDow - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${pad2(monthIndex + 1)}-${pad2(d)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

interface AdminMonthCalendarProps {
  viewYear: number;
  viewMonth: number;
  todayStr: string;
  selectedDate: string;
  exceptionsByDate: Map<string, AdminException[]>;
  bookingsByDate: Map<string, AdminBooking[]>;
  onShiftMonth: (delta: number) => void;
  onSelectDate: (dateStr: string, syncMonth?: boolean) => void;
}

export function AdminMonthCalendar({
  viewYear,
  viewMonth,
  todayStr,
  selectedDate,
  exceptionsByDate,
  bookingsByDate,
  onShiftMonth,
  onSelectDate,
}: AdminMonthCalendarProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
  const focusTargetDate = useMemo(() => {
    if (selectedDate.startsWith(monthPrefix)) return selectedDate;
    return monthCells.find((c) => c !== null) ?? "";
  }, [selectedDate, monthPrefix, monthCells]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, dateStr: string) => {
    let delta = 0;
    if (e.key === "ArrowRight") delta = 1;
    else if (e.key === "ArrowLeft") delta = -1;
    else if (e.key === "ArrowDown") delta = 7;
    else if (e.key === "ArrowUp") delta = -7;
    else return;

    e.preventDefault();
    const nextDate = addDays(dateStr, delta);
    onSelectDate(nextDate, true);
    requestAnimationFrame(() => {
      const btn = gridRef.current?.querySelector<HTMLButtonElement>(
        `[data-date="${nextDate}"]`
      );
      btn?.focus();
    });
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 pb-4">
        <button
          type="button"
          onClick={() => onShiftMonth(-1)}
          aria-label="Mes anterior"
          className="inline-flex h-11 w-11 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <h3 className="font-display text-2xl text-ivory">
          {formatMonthTitle(viewYear, viewMonth)}
        </h3>
        <button
          type="button"
          onClick={() => onShiftMonth(1)}
          aria-label="Mes siguiente"
          className="inline-flex h-11 w-11 items-center justify-center border hairline-subtle bg-void text-ivory hover:border-gold"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mb-2 text-xs text-mist">
        Usá las flechas del teclado o tocá un día para editarlo.
      </p>

      <div
        role="grid"
        aria-label={`Calendario de ${formatMonthTitle(viewYear, viewMonth)}`}
        ref={gridRef}
      >
        <div role="row" className="grid grid-cols-7 gap-1 text-center text-xs text-mist">
          {WEEK_DAYS_SHORT.map((d) => (
            <div key={d} role="columnheader" className="py-1.5 font-medium">
              {d}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1">
          {monthCells.map((dateStr, idx) => {
            if (!dateStr) {
              return <div key={`empty-${idx}`} className="min-h-[60px]" aria-hidden="true" />;
            }

            const dayNum = Number(dateStr.slice(8, 10));
            const list = exceptionsByDate.get(dateStr) ?? [];
            const dayBookings = bookingsByDate.get(dateStr) ?? [];
            const activeBookings = dayBookings.filter(
              (b) =>
                b.status === "confirmed" ||
                b.status === "held" ||
                b.status === "manual_review" ||
                b.status === "completed"
            );
            const reviewCount = dayBookings.filter((b) => b.status === "manual_review").length;
            const openCount = list.filter((e) => e.is_closed === 0).length;
            const closedCount = list.filter((e) => e.is_closed === 1).length;
            const isSelected = dateStr === selectedDate;
            const isToday = dateStr === todayStr;
            const isPast = dateStr < todayStr;
            const firstOpenEx = list.find((e) => e.is_closed === 0);
            const zoneTag = firstOpenEx
              ? firstOpenEx.host_location_label ||
                formatShortZoneLabel(firstOpenEx.host_timezone)
              : null;

            const statusParts: string[] = [];
            if (isToday) statusParts.push("hoy");
            if (isPast) statusParts.push("fecha pasada");
            if (reviewCount > 0) statusParts.push(`${reviewCount} para revisar`);
            if (activeBookings.length > 0) statusParts.push(`${activeBookings.length} reserva(s)`);
            if (openCount > 0) statusParts.push(`${openCount} horario(s) liberado(s)`);
            if (closedCount > 0 && openCount === 0) statusParts.push("día bloqueado");
            if (statusParts.length === 0) statusParts.push("sin publicar");

            const ariaLabel = `${formatReadableDate(dateStr)} — ${statusParts.join(", ")}`;

            return (
              <button
                key={dateStr}
                type="button"
                data-date={dateStr}
                tabIndex={dateStr === focusTargetDate ? 0 : -1}
                aria-label={ariaLabel}
                aria-pressed={isSelected}
                onKeyDown={(e) => handleKeyDown(e, dateStr)}
                onClick={() => onSelectDate(dateStr, false)}
                className={`flex min-h-[68px] flex-col items-start justify-between border p-1.5 text-left transition-colors sm:p-2 ${
                  isSelected
                    ? "border-2 border-gold bg-elevated text-ivory"
                    : reviewCount > 0
                      ? "border-[#f87171] bg-[#7f1d1d]/25 text-ivory hover:border-gold"
                      : activeBookings.length > 0
                        ? "border-gold/70 bg-gold/10 text-ivory hover:border-gold"
                        : openCount > 0
                          ? "border-ivory/40 bg-surface text-ivory hover:border-gold"
                          : closedCount > 0
                            ? "border-[#f87171]/60 bg-[#7f1d1d]/15 text-ivory/90 hover:border-gold"
                            : isPast
                              ? "border-white/5 bg-void/40 text-mist/60 line-through decoration-white/20 hover:border-white/25"
                              : "hairline-subtle bg-void text-ivory hover:border-gold/70"
                }`}
              >
                <span className="flex w-full flex-col items-start gap-0.5 text-xs font-semibold tabular-nums sm:flex-row sm:items-center sm:justify-between">
                  <span>{dayNum}</span>
                  {isToday && (
                    <span className="text-[11px] font-medium leading-none text-gold">Hoy</span>
                  )}
                </span>

                <span className="flex w-full flex-col gap-0.5 text-[11px] leading-tight">
                  {reviewCount > 0 ? (
                    <span className="truncate font-medium text-[#fca5a5]">
                      ! {reviewCount} revisar
                    </span>
                  ) : activeBookings.length > 0 ? (
                    <span className="truncate font-medium text-gold">
                      ● {activeBookings.length} cita{activeBookings.length === 1 ? "" : "s"}
                    </span>
                  ) : null}
                  {openCount > 0 && (
                    <span className="truncate text-ivory">
                      Abierto {zoneTag ? `· ${zoneTag}` : ""}
                    </span>
                  )}
                  {closedCount > 0 && openCount === 0 && activeBookings.length === 0 && (
                    <span className="truncate text-[#fca5a5]">Bloqueado</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Leyenda que no depende solo del color */}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t hairline-subtle pt-3 text-xs text-mist">
        <span>Abierto: fecha liberada</span>
        <span>● cita: con reservas</span>
        <span>! revisar: requiere aprobación</span>
        <span>Bloqueado: cerrado a reservas</span>
        <span>Borde grueso dorado: día elegido</span>
      </div>
    </div>
  );
}
