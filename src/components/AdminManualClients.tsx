"use client";

import React, { useState } from "react";
import { Check, Copy, Link2, UserPlus } from "lucide-react";
import type { AdminSessionType } from "./AdminScheduleTabs";
import { TimezoneSelect } from "./TimezoneSelect";

export interface AdminClientRow {
  id: string;
  alias: string;
  email: string | null;
  telegram_handle: string | null;
  timezone: string;
  created_at: string;
}

export interface AdminManualPaymentRow {
  id: string;
  user_id: string;
  booking_id: string | null;
  paid_at: string;
  amount_minor: number;
  currency: string;
  is_credit: number;
  note: string;
  created_by_admin: string;
  created_at: string;
}

export interface AdminAuditRow {
  id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

interface AdminManualClientsProps {
  sessionTypes: AdminSessionType[];
  clients: AdminClientRow[];
  manualPayments: AdminManualPaymentRow[];
  auditLog: AdminAuditRow[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminManualClients({
  sessionTypes,
  clients,
  manualPayments,
  auditLog,
  onFeedback,
  onRefresh,
}: AdminManualClientsProps) {
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [telegramHandle, setTelegramHandle] = useState("");
  const [timezone, setTimezone] = useState("America/Argentina/Buenos_Aires");
  const [limitsNotes, setLimitsNotes] = useState("");

  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountMajor, setAmountMajor] = useState("30.85");
  const [currency, setCurrency] = useState("EUR");
  const [mode, setMode] = useState<"credit" | "appointment">("credit");
  const [note, setNote] = useState("");

  const [sessionTypeId, setSessionTypeId] = useState(sessionTypes[0]?.id ?? "");
  const [apptDate, setApptDate] = useState("");
  const [apptTime, setApptTime] = useState("18:00");

  const [busy, setBusy] = useState(false);
  const [generatedClaimUrl, setGeneratedClaimUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setGeneratedClaimUrl(null);
    try {
      const amountMinor = Math.round(Number(amountMajor.replace(",", ".")) * 100);
      const res = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alias,
          email: email || undefined,
          telegramHandle: telegramHandle || undefined,
          timezone,
          limitsNotes,
          paidAt,
          amountMinor,
          currency,
          mode,
          note,
          appointment:
            mode === "appointment"
              ? {
                  sessionTypeId: sessionTypeId || sessionTypes[0]?.id,
                  dateLocal: apptDate,
                  startTimeLocal: apptTime,
                }
              : undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        claimUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo registrar el cliente manual.");
        return;
      }
      setGeneratedClaimUrl(json.claimUrl ?? null);
      setAlias("");
      setEmail("");
      setTelegramHandle("");
      setNote("");
      onFeedback("Cliente manual y pago registrados con auditoría. Copiá el enlace de reclamación.");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateClaim = async (userId: string) => {
    const res = await fetch("/api/admin/clients/claim-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const json = (await res.json()) as { ok?: boolean; claimUrl?: string; error?: string };
    if (res.ok && json.ok && json.claimUrl) {
      setGeneratedClaimUrl(json.claimUrl);
      onFeedback("Nuevo enlace de reclamación de un solo uso generado (72 h).");
      await onRefresh();
    } else {
      onFeedback(json.error || "No se pudo generar el enlace.");
    }
  };

  const copyClaim = async () => {
    if (!generatedClaimUrl) return;
    try {
      await navigator.clipboard.writeText(generatedClaimUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="mt-6 space-y-8">
      {generatedClaimUrl && (
        <div className="border hairline-gold bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">
            Enlace de reclamación de un solo uso (válido 72 h)
          </p>
          <p className="mt-1 text-xs text-mist">
            Mandale este enlace por Telegram al cliente para que reclame su ficha. Se invalida en
            cuanto lo usa.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <code className="break-all border hairline-subtle bg-void px-3 py-2 font-mono text-xs text-ivory">
              {generatedClaimUrl}
            </code>
            <button
              type="button"
              onClick={copyClaim}
              className="inline-flex min-h-[40px] items-center gap-1.5 border hairline-gold px-4 text-xs font-semibold text-gold hover:bg-elevated"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copiado" : "Copiar enlace"}</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 border hairline-gold bg-surface p-6 lg:col-span-6"
        >
          <div className="flex items-center gap-2 text-gold">
            <UserPlus className="h-5 w-5" />
            <h2 className="font-display text-2xl text-ivory">
              Alta manual de cliente (pago fuera del sistema)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs text-mist">
              Alias *
              <input
                required
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Telegram (opcional)
              <input
                placeholder="@usuario"
                value={telegramHandle}
                onChange={(e) => setTelegramHandle(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Email (opcional)
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Zona horaria del cliente
              <TimezoneSelect
                value={timezone}
                onChange={setTimezone}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t hairline-subtle pt-4 sm:grid-cols-3">
            <label className="text-xs text-mist">
              Fecha de pago *
              <input
                required
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Importe *
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={amountMajor}
                onChange={(e) => setAmountMajor(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Moneda
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              >
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
                <option value="ARS">ARS</option>
                <option value="GBP">GBP</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-ivory">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="manual_mode"
                checked={mode === "credit"}
                onChange={() => setMode("credit")}
              />
              Dejar como crédito disponible
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="manual_mode"
                checked={mode === "appointment"}
                onChange={() => setMode("appointment")}
              />
              Asignar a una cita concreta
            </label>
          </div>

          {mode === "appointment" && (
            <div className="grid grid-cols-1 gap-3 border hairline-subtle bg-void/70 p-3 sm:grid-cols-3">
              <label className="text-xs text-mist">
                Sesión
                <select
                  value={sessionTypeId}
                  onChange={(e) => setSessionTypeId(e.target.value)}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-xs text-ivory"
                >
                  {sessionTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-mist">
                Fecha cita
                <input
                  required
                  type="date"
                  value={apptDate}
                  onChange={(e) => setApptDate(e.target.value)}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-xs text-ivory"
                />
              </label>
              <label className="text-xs text-mist">
                Hora (tu zona)
                <input
                  required
                  type="time"
                  value={apptTime}
                  onChange={(e) => setApptTime(e.target.value)}
                  className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-2 text-xs text-ivory"
                />
              </label>
            </div>
          )}

          <label className="block text-xs text-mist">
            Nota del pago (ej. comprobante Telegram / transferencia)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>

          <label className="block text-xs text-mist">
            Notas de límites (opcional)
            <textarea
              rows={2}
              value={limitsNotes}
              onChange={(e) => setLimitsNotes(e.target.value)}
              className="mt-1 w-full border hairline-subtle bg-void p-2.5 text-sm text-ivory"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            {busy ? "Guardando..." : "Registrar cliente y generar enlace"}
          </button>
        </form>

        <div className="space-y-6 lg:col-span-6">
          <section className="border hairline-subtle bg-surface p-5">
            <h3 className="font-display text-2xl text-ivory">Clientes registrados</h3>
            {clients.length === 0 ? (
              <p className="mt-3 text-xs text-mist">Todavía no hay clientes cargados.</p>
            ) : (
              <ul className="mt-3 divide-y divide-white/10 text-xs">
                {clients.map((c) => {
                  const pays = manualPayments.filter((p) => p.user_id === c.id);
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <div>
                        <p className="text-sm font-semibold text-ivory">
                          {c.alias}{" "}
                          {c.telegram_handle && (
                            <span className="font-mono text-xs text-gold">{c.telegram_handle}</span>
                          )}
                        </p>
                        <p className="text-mist">
                          {c.email || "Sin email"} · {pays.length} pago(s) manual(es)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRegenerateClaim(c.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 border hairline-gold px-3 text-[11px] font-semibold text-gold hover:bg-elevated"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Enlace reclamo</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="border hairline-subtle bg-surface p-5">
            <h3 className="font-display text-2xl text-ivory">Auditoría (quién y cuándo)</h3>
            {auditLog.length === 0 ? (
              <p className="mt-3 text-xs text-mist">Sin movimientos registrados todavía.</p>
            ) : (
              <ul className="mt-3 max-h-64 divide-y divide-white/10 overflow-y-auto text-xs">
                {auditLog.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="font-medium text-ivory">
                      {a.action} · <span className="text-gold">{a.admin_email}</span>
                    </p>
                    <p className="text-mist">
                      {a.created_at.replace("T", " ").slice(0, 19)} UTC · {a.target_type}:{" "}
                      {a.target_id}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
