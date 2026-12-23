"use client";

import React, { useMemo, useState } from "react";
import type { AdminBooking } from "./AdminDashboard";
import {
  BOOKING_STATUS_LABELS,
  formatMoney,
  formatReadableDate,
  formatTimeInZone,
} from "@/lib/admin-labels";

interface AdminBookingsTabProps {
  bookings: AdminBooking[];
  hostTimezone: string;
  onBookingAction: (id: string, action: string) => Promise<void>;
  onGoToClients: () => void;
}

export function AdminBookingsTab({
  bookings,
  hostTimezone,
  onBookingAction,
  onGoToClients,
}: AdminBookingsTabProps) {
  const [bookingSearch, setBookingSearch] = useState("");

  const groupedBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    const filtered = bookings.filter((b) => {
      if (!q) return true;
      return (
        b.expectedItemName.toLowerCase().includes(q) ||
        (b.throneGifterUsername || "").toLowerCase().includes(q) ||
        (b.codeHint || "").toLowerCase().includes(q) ||
        b.slotDateAr.includes(q) ||
        (BOOKING_STATUS_LABELS[b.status] || "").toLowerCase().includes(q)
      );
    });
    const groups = new Map<string, AdminBooking[]>();
    for (const b of filtered) {
      const list = groups.get(b.slotDateAr) ?? [];
      list.push(b);
      groups.set(b.slotDateAr, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [bookings, bookingSearch]);

  return (
    <section className="mt-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b hairline-gold pb-4">
        <div>
          <h2 className="font-display text-3xl text-ivory">Reservas</h2>
          <p className="mt-1 text-sm text-mist">
            Registrarse por la web no da privilegios hasta que exista un pago confirmado.
          </p>
        </div>
        <label className="block min-w-[240px] text-xs text-mist">
          Buscar por cliente, sesión o fecha
          <input
            type="search"
            value={bookingSearch}
            onChange={(e) => setBookingSearch(e.target.value)}
            placeholder="Ej. usuario, 2027-01…"
            className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
          />
        </label>
      </div>

      {groupedBookings.length === 0 ? (
        <div className="space-y-3 py-4 text-sm text-mist">
          <p>
            {bookings.length === 0
              ? "No hay reservas registradas todavía."
              : "No encontramos reservas con esa búsqueda."}
          </p>
          <button
            type="button"
            onClick={onGoToClients}
            className="min-h-[44px] border-b border-gold px-1 text-sm text-gold hover:text-ivory"
          >
            Anotar pago manual fuera del sistema →
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedBookings.map(([dateStr, items]) => (
            <section key={dateStr} className="space-y-3">
              <h3 className="border-b hairline-subtle pb-2 font-display text-2xl text-gold">
                {formatReadableDate(dateStr)}
              </h3>
              <ul className="divide-y divide-white/10">
                {items.map((b) => (
                  <li
                    key={b.id}
                    className="flex flex-col justify-between gap-4 py-4 md:flex-row md:items-center"
                  >
                    <div className="space-y-1 text-sm">
                      <p className="font-medium text-ivory">
                        <span className="tabular-nums text-gold">
                          {formatTimeInZone(b.slotStartUtc, hostTimezone)}
                        </span>{" "}
                        · {b.expectedItemName}
                      </p>
                      <p className="text-xs text-mist">
                        {BOOKING_STATUS_LABELS[b.status] || b.status} ·{" "}
                        {formatMoney(b.expectedAmountMinor, b.expectedCurrency)} ·{" "}
                        {b.paymentSource === "manual_admin"
                          ? "Pago anotado por Juli"
                          : "Verificado en Throne"}
                        {b.throneGifterUsername ? ` · ${b.throneGifterUsername}` : ""}
                        {b.codeHint ? ` · Cód. terminación ${b.codeHint}` : ""}
                      </p>
                      {b.manualReviewReason && (
                        <p className="text-xs text-[#fca5a5]">{b.manualReviewReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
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
                            Rechazar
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
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
