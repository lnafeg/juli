"use client";

import React, { useMemo, useState } from "react";
import { AdminConfirmButton } from "./AdminConfirmButton";
import type { AdminClientRow, AdminManualPaymentRow } from "./AdminManualClients";

type ClientStateFilter = "all" | "initial_paid" | "no_payment" | "paid_external" | "with_appointment";

function getClientState(c: AdminClientRow, pays: AdminManualPaymentRow[]): {
  key: Exclude<ClientStateFilter, "all">;
  label: string;
} {
  if (pays.length === 0 && !c.initial_paid_at) {
    return { key: "no_payment", label: "Sin pago todavía" };
  }
  const hasAppointment = pays.some((p) => Boolean(p.booking_id) || Boolean(p.redeemed_at) || p.is_credit === 0);
  if (hasAppointment) {
    return { key: "with_appointment", label: "Con cita" };
  }
  if (pays.length > 0) {
    return { key: "paid_external", label: "Pagó fuera del sistema" };
  }
  return { key: "initial_paid", label: "In1tial pagado" };
}

interface AdminClientsListProps {
  clients: AdminClientRow[];
  manualPayments: AdminManualPaymentRow[];
  onRegenerateClaim: (userId: string) => Promise<void>;
  onToggleInitialPaid: (userId: string, paid: boolean) => Promise<void>;
  onMergeClients: (sourceUserId: string, targetUserId: string) => Promise<void>;
}

export function AdminClientsList({
  clients,
  manualPayments,
  onRegenerateClaim,
  onToggleInitialPaid,
  onMergeClients,
}: AdminClientsListProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ClientStateFilter>("all");
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<string>("");

  const enriched = useMemo(() => {
    const tgCounts = new Map<string, number>();
    for (const c of clients) {
      const tg = (c.telegram_handle || "").trim().toLowerCase();
      if (tg) tgCounts.set(tg, (tgCounts.get(tg) ?? 0) + 1);
    }
    return clients.map((c) => {
      const pays = manualPayments.filter((p) => p.user_id === c.id);
      const tg = (c.telegram_handle || "").trim().toLowerCase();
      const possibleDuplicate = Boolean(tg && (tgCounts.get(tg) ?? 0) > 1);
      return { client: c, pays, state: getClientState(c, pays), possibleDuplicate };
    });
  }, [clients, manualPayments]);

  const counts = useMemo(
    () => ({
      all: enriched.length,
      initial_paid: enriched.filter((x) => Boolean(x.client.initial_paid_at)).length,
      no_payment: enriched.filter((x) => x.state.key === "no_payment").length,
      paid_external: enriched.filter((x) => x.state.key === "paid_external").length,
      with_appointment: enriched.filter((x) => x.state.key === "with_appointment").length,
    }),
    [enriched]
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ client: c, state }) => {
      if (filter === "initial_paid" && !c.initial_paid_at) return false;
      if (filter !== "all" && filter !== "initial_paid" && state.key !== filter) return false;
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
    { id: "initial_paid", label: "In1tial pagado", count: counts.initial_paid },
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
          {filteredClients.map(({ client: c, pays, state, possibleDuplicate }) => {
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
                    {Boolean(c.initial_paid_at) && (
                      <span className="border border-gold bg-elevated px-2 py-0.5 text-xs font-medium text-gold">
                        In1tial pagado
                      </span>
                    )}
                    {possibleDuplicate && (
                      <span className="border border-amber-400/70 px-2 py-0.5 text-xs text-amber-200">
                        Posible duplicado
                      </span>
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
                <div className="flex flex-wrap gap-2">
                  {c.initial_paid_at ? (
                    <AdminConfirmButton
                      label="Quitar In1tial"
                      confirmLabel="Sí, quitar"
                      className="min-h-[44px] border hairline-subtle px-3.5 text-xs font-medium text-mist hover:border-[#f87171] hover:text-[#fca5a5]"
                      onConfirm={() => onToggleInitialPaid(c.id, false)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleInitialPaid(c.id, true)}
                      className="min-h-[44px] border border-gold px-3.5 text-xs font-medium text-gold hover:bg-elevated"
                    >
                      Marcar In1tial pagado
                    </button>
                  )}
                  {clients.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (mergeSourceId === c.id) {
                          setMergeSourceId(null);
                          setMergeTargetId("");
                        } else {
                          const firstOther = clients.find((x) => x.id !== c.id);
                          setMergeSourceId(c.id);
                          setMergeTargetId(firstOther?.id || "");
                        }
                      }}
                      className="min-h-[44px] border hairline-subtle px-3.5 text-xs font-medium text-mist hover:border-gold hover:text-gold"
                    >
                      {mergeSourceId === c.id ? "Cerrar" : "Vincular / fusionar"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRegenerateClaim(c.id)}
                    className="min-h-[44px] border hairline-subtle px-4 text-xs font-medium text-ivory hover:border-gold hover:text-gold"
                  >
                    Nuevo enlace
                  </button>
                </div>

                {mergeSourceId === c.id && (
                  <div className="mt-3 w-full space-y-2 border-l-2 border-gold bg-surface/70 px-4 py-3 text-xs">
                    <p className="text-ivory">
                      Unir «{c.alias}» con otra cuenta (conserva pagos, reservas e In1tial):
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Elegir cuenta destino"
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className="min-h-[42px] flex-1 border hairline-subtle bg-void px-3 text-xs text-ivory"
                      >
                        {clients
                          .filter((other) => other.id !== c.id)
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              {other.alias}
                              {other.telegram_handle ? ` (${other.telegram_handle})` : ""}
                              {other.email ? ` — ${other.email}` : ""}
                            </option>
                          ))}
                      </select>
                      <AdminConfirmButton
                        label="Vincular"
                        confirmLabel="Sí, fusionar"
                        className="min-h-[42px] border border-gold bg-elevated px-4 text-xs font-medium text-gold"
                        onConfirm={async () => {
                          if (!mergeTargetId) return;
                          await onMergeClients(c.id, mergeTargetId);
                          setMergeSourceId(null);
                          setMergeTargetId("");
                        }}
                      />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
