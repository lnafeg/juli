"use client";

import React, { useMemo, useState } from "react";
import type { AdminClientRow, AdminManualPaymentRow } from "./AdminManualClients";

type ClientStateFilter = "all" | "no_payment" | "paid_external" | "with_appointment";

function getClientState(pays: AdminManualPaymentRow[]): {
  key: Exclude<ClientStateFilter, "all">;
  label: string;
} {
  if (pays.length === 0) {
    return { key: "no_payment", label: "Sin pago todavía" };
  }
  const hasAppointment = pays.some((p) => Boolean(p.booking_id) || Boolean(p.redeemed_at) || p.is_credit === 0);
  if (hasAppointment) {
    return { key: "with_appointment", label: "Con cita" };
  }
  return { key: "paid_external", label: "Pagó fuera del sistema" };
}

interface AdminClientsListProps {
  clients: AdminClientRow[];
  manualPayments: AdminManualPaymentRow[];
  onRegenerateClaim: (userId: string) => Promise<void>;
}

export function AdminClientsList({
  clients,
  manualPayments,
  onRegenerateClaim,
}: AdminClientsListProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ClientStateFilter>("all");

  const enriched = useMemo(
    () =>
      clients.map((c) => {
        const pays = manualPayments.filter((p) => p.user_id === c.id);
        return { client: c, pays, state: getClientState(pays) };
      }),
    [clients, manualPayments]
  );

  const counts = useMemo(
    () => ({
      all: enriched.length,
      no_payment: enriched.filter((x) => x.state.key === "no_payment").length,
      paid_external: enriched.filter((x) => x.state.key === "paid_external").length,
      with_appointment: enriched.filter((x) => x.state.key === "with_appointment").length,
    }),
    [enriched]
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ client: c, state }) => {
      if (filter !== "all" && state.key !== filter) return false;
      if (!q) return true;
      return (
        c.alias.toLowerCase().includes(q) ||
        (c.telegram_handle || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q)
      );
    });
  }, [enriched, search, filter]);

  const filterChips: Array<{ id: ClientStateFilter; label: string; count: number }> = [
    { id: "all", label: "Todos", count: counts.all },
    { id: "no_payment", label: "Sin pago todavía", count: counts.no_payment },
    { id: "paid_external", label: "Pagó fuera del sistema", count: counts.paid_external },
    { id: "with_appointment", label: "Con cita", count: counts.with_appointment },
  ];

  return (
    <section className="space-y-4 border-t hairline-gold pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
      <div>
        <h3 className="font-display text-3xl text-ivory">Clientes registrados</h3>
        <p className="mt-1 text-sm text-mist">
          Registrarse por la web no da acceso ni prioridad hasta que exista un pago confirmado.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {filterChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={filter === chip.id}
            onClick={() => setFilter(chip.id)}
            className={`min-h-[44px] border px-3 text-xs ${
              filter === chip.id
                ? "border-gold bg-elevated font-medium text-ivory"
                : "hairline-subtle text-mist hover:text-ivory"
            }`}
          >
            {chip.label} ({chip.count})
          </button>
        ))}
      </div>

      <label className="block text-xs text-mist">
        Buscar cliente
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Por alias, Telegram o correo…"
          className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
        />
      </label>

      {filteredClients.length === 0 ? (
        <p className="py-4 text-sm text-mist">
          {clients.length === 0
            ? "Todavía no hay clientes cargados."
            : "No encontramos clientes con ese filtro o búsqueda."}
        </p>
      ) : (
        <ul className="divide-y divide-white/10">
          {filteredClients.map(({ client: c, pays, state }) => {
            const origins = Array.from(
              new Set(pays.map((p) => p.payment_origin).filter(Boolean))
            );
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ivory">{c.alias}</span>
                    {c.telegram_handle && (
                      <span className="font-mono text-xs text-gold">{c.telegram_handle}</span>
                    )}
                    <span
                      className={`border px-2 py-0.5 text-xs ${
                        state.key === "with_appointment"
                          ? "border-gold text-gold"
                          : state.key === "paid_external"
                            ? "border-ivory/40 text-ivory"
                            : "hairline-subtle text-mist"
                      }`}
                    >
                      {state.label}
                    </span>
                  </div>
                  <p className="text-xs text-mist">
                    {c.email || "Sin correo"}
                    {pays.length > 0 ? ` · ${pays.length} pago(s) manual(es)` : ""}
                    {origins.length > 0 ? ` (${origins.join(", ")})` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRegenerateClaim(c.id)}
                  className="min-h-[44px] border hairline-gold px-4 text-xs font-medium text-gold hover:bg-elevated"
                >
                  Nuevo enlace
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
