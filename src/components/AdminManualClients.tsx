"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { AdminException, AdminSessionType } from "./AdminScheduleTabs";
import { TimezoneSelect } from "./TimezoneSelect";
import { AdminClientsList } from "./AdminClientsList";
import { formatFriendlyTimezone, formatShortZoneLabel } from "@/lib/timezone-label";
import { formatMoney } from "@/lib/admin-labels";
import { localDateTimeToUtc, parseTimeToMinutes } from "@/server/timezone";

export interface AdminClientRow {
  id: string;
  alias: string;
  email: string | null;
  telegram_handle: string | null;
  timezone: string;
  initial_paid_at?: string | null;
  initial_paid_note?: string;
  created_at: string;
}

export interface AdminManualPaymentRow {
  id: string;
  user_id: string;
  booking_id: string | null;
  paid_at: string;
  amount_minor: number;
  currency: string;
  payment_origin?: string;
  is_credit: number;
  redeemed_at?: string | null;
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
  hostTimezone: string;
  hostLocationLabel: string;
  sessionTypes: AdminSessionType[];
  exceptions?: AdminException[];
  clients: AdminClientRow[];
  manualPayments: AdminManualPaymentRow[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

function formatDualTimePreview(
  dateLocal: string,
  timeLocal: string,
  hostTz: string,
  clientTz: string
): { hostLabel: string; clientLabel: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateLocal) || !/^\d{2}:\d{2}$/.test(timeLocal)) return null;
  try {
    const startMin = parseTimeToMinutes(timeLocal);
    const utc = localDateTimeToUtc(dateLocal, startMin, hostTz);
    const fmt = (tz: string) =>
      new Intl.DateTimeFormat("es-AR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: tz,
      }).format(utc);
    return { hostLabel: fmt(hostTz), clientLabel: fmt(clientTz) };
  } catch {
    return null;
  }
}

export function AdminManualClients({
  hostTimezone,
  hostLocationLabel,
  sessionTypes,
  exceptions = [],
  clients,
  manualPayments,
  onFeedback,
  onRefresh,
}: AdminManualClientsProps) {
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [telegramHandle, setTelegramHandle] = useState("");
  const [timezone, setTimezone] = useState("America/Argentina/Buenos_Aires");
  const [limitsNotes, setLimitsNotes] = useState("");
  const [initialPaid, setInitialPaid] = useState(false);

  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountMajor, setAmountMajor] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [paymentOrigin, setPaymentOrigin] = useState("Transferencia");
  const [customOrigin, setCustomOrigin] = useState("");
  const [mode, setMode] = useState<"credit" | "appointment">("credit");
  const [note, setNote] = useState("");

  const [sessionTypeId, setSessionTypeId] = useState(sessionTypes[0]?.id ?? "");
  const [apptDate, setApptDate] = useState("");
  const [apptTime, setApptTime] = useState("18:00");
  const [apptTimezone, setApptTimezone] = useState(hostTimezone);

  useEffect(() => {
    if (!apptDate) {
      setApptTimezone(hostTimezone);
      return;
    }
    const matching = exceptions.find(
      (ex) =>
        ex.date_ar === apptDate &&
        ex.is_closed === 0 &&
        ex.host_timezone &&
        (!ex.session_type_id || ex.session_type_id === (sessionTypeId || sessionTypes[0]?.id))
    );
    setApptTimezone(matching?.host_timezone || hostTimezone);
  }, [apptDate, sessionTypeId, sessionTypes, exceptions, hostTimezone]);

  const apptZoneLabel = formatShortZoneLabel(apptTimezone) || hostLocationLabel;

  const [busy, setBusy] = useState(false);
  const [generatedClaimUrl, setGeneratedClaimUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedSession =
    sessionTypes.find((s) => s.id === (sessionTypeId || sessionTypes[0]?.id)) ?? null;

  const timePreview = useMemo(() => {
    if (mode !== "appointment") return null;
    return formatDualTimePreview(apptDate, apptTime, apptTimezone, timezone);
  }, [mode, apptDate, apptTime, apptTimezone, timezone]);

  const parsedAmountMinor = Math.round((Number(amountMajor.replace(",", ".")) || 0) * 100);

  const effectiveOrigin = paymentOrigin === "Otro" ? customOrigin.trim() : paymentOrigin;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmountMinor <= 0) {
      onFeedback("Indicá el importe real que pagó el cliente.");
      return;
    }
    if (!effectiveOrigin) {
      onFeedback("Elegí o indicá el origen del pago.");
      return;
    }
    setBusy(true);
    setGeneratedClaimUrl(null);
    try {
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
          amountMinor: parsedAmountMinor,
          currency,
          paymentOrigin: effectiveOrigin,
          mode,
          initialPaid,
          note,
          appointment:
            mode === "appointment"
              ? {
                  sessionTypeId: sessionTypeId || sessionTypes[0]?.id,
                  dateLocal: apptDate,
                  startTimeLocal: apptTime,
                  timezone: apptTimezone,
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
      setAmountMajor("");
      setPaymentOrigin("Transferencia");
      setCustomOrigin("");
      setNote("");
      setInitialPaid(false);
      onFeedback("Cliente registrado. Copiá el enlace de un solo uso para mandárselo.");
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
      onFeedback("Nuevo enlace de reclamación generado (válido 72 h, un solo uso).");
      await onRefresh();
    } else {
      onFeedback(json.error || "No se pudo generar el enlace.");
    }
  };

  const handleToggleInitialPaid = async (userId: string, paid: boolean) => {
    const res = await fetch("/api/admin/clients/initial", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, paid }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && json.ok) {
      onFeedback(
        paid
          ? "Cliente marcado con In1tial pagado. No tendrá que volver a pagarlo."
          : "Marca de In1tial pagado quitada."
      );
      await onRefresh();
    } else {
      onFeedback(json.error || "No se pudo actualizar el estado de In1tial.");
    }
  };

  const handleMergeClients = async (sourceUserId: string, targetUserId: string) => {
    const res = await fetch("/api/admin/clients/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceUserId, targetUserId }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && json.ok) {
      onFeedback("Fichas vinculadas y fusionadas conservando historial, pagos e In1tial.");
      await onRefresh();
    } else {
      onFeedback(json.error || "No se pudieron vincular las fichas.");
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
    <div className="mt-8 space-y-8">
      {generatedClaimUrl && (
        <div role="status" className="border-l-2 border-gold bg-surface/80 px-5 py-4">
          <p className="text-sm font-medium text-gold">
            Enlace listo para compartir (válido 72 h, un solo uso)
          </p>
          <p className="mt-1 text-xs text-mist">
            Cuando el cliente lo abra, entra directo a su cuenta y este enlace deja de servir.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <code className="max-w-full break-all border hairline-subtle bg-void px-3 py-2 font-mono text-xs text-ivory">
              {generatedClaimUrl}
            </code>
            <button
              type="button"
              onClick={copyClaim}
              className="inline-flex min-h-[44px] items-center gap-2 border hairline-gold px-4 text-sm text-gold hover:bg-elevated"
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copied ? "Copiado" : "Copiar enlace"}</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Formulario en dos preguntas */}
        <form
          onSubmit={handleSubmit}
          className="space-y-6 border-t hairline-gold pt-5 lg:col-span-6"
        >
          <div>
            <h2 className="font-display text-3xl text-ivory">
              Anotar pago fuera del sistema
            </h2>
            <p className="mt-1 text-sm text-mist">
              Usá este flujo solo si el cliente ya te pagó por fuera de la web. Los campos con * son
              obligatorios.
            </p>
          </div>

          {/* Pregunta 1 */}
          <fieldset className="space-y-3 border-b hairline-subtle pb-5">
            <legend className="font-display text-2xl text-ivory">
              1. Ya pagó fuera del sistema: ¿qué le dejás?
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={mode === "credit"}
                onClick={() => setMode("credit")}
                className={`min-h-[48px] border px-4 text-left text-sm ${
                  mode === "credit"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                <span className="block font-medium">Saldo para elegir fecha</span>
                <span className="text-xs text-mist">Coordina horario más adelante</span>
              </button>
              <button
                type="button"
                aria-pressed={mode === "appointment"}
                onClick={() => setMode("appointment")}
                className={`min-h-[48px] border px-4 text-left text-sm ${
                  mode === "appointment"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                <span className="block font-medium">Cita cerrada</span>
                <span className="text-xs text-mist">Ya acordaron día y hora</span>
              </button>
            </div>
          </fieldset>

          {/* Pregunta 2 */}
          <div className="space-y-4">
            <h3 className="font-display text-2xl text-ivory">
              2. Datos del cliente y del pago
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs text-mist">
                Alias *
                <input
                  required
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Telegram (opcional)
                <input
                  placeholder="@usuario"
                  value={telegramHandle}
                  onChange={(e) => setTelegramHandle(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                />
              </label>
              <label className="block text-xs text-mist">
                Correo (opcional)
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Zona horaria del cliente
                <TimezoneSelect
                  value={timezone}
                  onChange={setTimezone}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
            </div>

            <label className="flex min-h-[44px] items-center gap-3 text-sm text-ivory">
              <input
                type="checkbox"
                checked={initialPaid}
                onChange={(e) => setInitialPaid(e.target.checked)}
                className="h-5 w-5 accent-[#c91858]"
              />
              <span>Ya pagó el In1tial (no volver a cobrárselo en fechas abiertas)</span>
            </label>

            <div className="grid grid-cols-1 gap-3 border-t hairline-subtle pt-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <p className="text-xs text-mist">Origen del pago *</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {["Transferencia", "Throne manual", "Bizum", "Efectivo", "Otro"].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={paymentOrigin === opt}
                      onClick={() => setPaymentOrigin(opt)}
                      className={`min-h-[44px] border px-3 text-xs ${
                        paymentOrigin === opt
                          ? "border-gold bg-elevated font-medium text-ivory"
                          : "hairline-subtle text-mist hover:text-ivory"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {paymentOrigin === "Otro" && (
                  <input
                    required
                    aria-label="Especificar origen del pago"
                    value={customOrigin}
                    onChange={(e) => setCustomOrigin(e.target.value)}
                    placeholder="Indicá por dónde pagó"
                    className="mt-2 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                  />
                )}
              </div>
              <label className="block text-xs text-mist">
                Fecha de pago *
                <input
                  required
                  type="date"
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Importe real pagado * (referencia habitual: 30,85 €)
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Ej. 30.85"
                  value={amountMajor}
                  onChange={(e) => setAmountMajor(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                />
              </label>
              <label className="block text-xs text-mist">
                Moneda *
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                  <option value="GBP">GBP</option>
                </select>
              </label>
            </div>

            {mode === "appointment" && (
              <div className="space-y-3 border-l-2 border-gold/50 pl-4 pt-1">
                <p className="text-xs text-mist">
                  La hora de la cita se toma en la zona elegida para esa fecha ({apptZoneLabel}).
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs text-mist">
                    Sesión *
                    <select
                      value={sessionTypeId}
                      onChange={(e) => setSessionTypeId(e.target.value)}
                      className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                    >
                      {sessionTypes.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-mist">
                    Fecha de la cita *
                    <input
                      required
                      type="date"
                      value={apptDate}
                      onChange={(e) => setApptDate(e.target.value)}
                      className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                    />
                  </label>
                  <label className="block text-xs text-mist">
                    Hora ({apptZoneLabel}) *
                    <input
                      required
                      type="time"
                      value={apptTime}
                      onChange={(e) => setApptTime(e.target.value)}
                      className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-2 text-sm text-ivory"
                    />
                  </label>
                </div>
                <label className="block text-xs text-mist">
                  Zona horaria de la cita
                  <TimezoneSelect
                    value={apptTimezone}
                    onChange={setApptTimezone}
                    className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  />
                </label>
              </div>
            )}

            <label className="block text-xs text-mist">
              Nota del pago (opcional)
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej. Comprobante recibido por Telegram"
                className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
              />
            </label>

            <label className="block text-xs text-mist">
              Notas de límites (opcional)
              <textarea
                rows={2}
                value={limitsNotes}
                onChange={(e) => setLimitsNotes(e.target.value)}
                className="mt-1 w-full border hairline-subtle bg-void p-3 text-sm text-ivory"
              />
            </label>
          </div>

          {/* Resumen previo */}
          <div className="space-y-1.5 border-l-2 border-gold bg-surface/60 px-4 py-3 text-sm">
            <p className="text-xs text-gold">Resumen antes de guardar</p>
            <p className="text-ivory">
              <strong>{alias.trim() || "Cliente"}</strong> ·{" "}
              {parsedAmountMinor > 0 ? formatMoney(parsedAmountMinor, currency) : "Importe pendiente"}
              {effectiveOrigin ? ` por ${effectiveOrigin}` : ""} ·{" "}
              {mode === "appointment" ? "Cita cerrada" : "Saldo disponible"}
            </p>
            {mode === "appointment" && timePreview && (
              <p className="text-xs text-mist">
                {selectedSession ? `${selectedSession.title} — ` : ""}
                Tu hora ({apptZoneLabel}):{" "}
                <strong className="text-ivory">{timePreview.hostLabel}</strong> · Hora del cliente
                ({formatFriendlyTimezone(timezone)}):{" "}
                <strong className="text-ivory">{timePreview.clientLabel}</strong>
              </p>
            )}
            <p className="text-xs text-mist">
              Al guardar se creará un enlace de un solo uso (caduca en 72 h) para que el cliente
              reclame su ficha sin pedirle documentos ni datos bancarios.
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[48px] w-full bg-crimson px-5 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            {busy ? "Guardando…" : "Guardar cliente y crear enlace de acceso"}
          </button>
        </form>

        <AdminClientsList
          clients={clients}
          manualPayments={manualPayments}
          onRegenerateClaim={handleRegenerateClaim}
          onToggleInitialPaid={handleToggleInitialPaid}
          onMergeClients={handleMergeClients}
        />
      </div>
    </div>
  );
}
