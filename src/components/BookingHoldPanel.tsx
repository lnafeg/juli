"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Clock, Copy } from "lucide-react";

export interface ActiveHoldDTO {
  id: string;
  status: string;
  skipInitialPayment?: boolean;
  bookingCode: string;
  statusToken: string;
  holdExpiresAt: string;
  sessionTitle: string;
  durationMinutes: number;
  slotStartUtc: string;
  slotDateAr: string;
  slotTimeAr: string;
  hostLocationLabel?: string;
  throneItemName: string;
  throneItemUrl: string;
  expectedAmountMinor: number;
  expectedCurrency: string;
  instructions: string;
}

interface BookingHoldPanelProps {
  hold: ActiveHoldDTO;
  remainingSec: number;
  onReset: () => void;
}

function formatAmount(minor: number, currency: string): string {
  const major = minor / 100;
  const formatted = major.toFixed(major % 1 === 0 ? 0 : 2).replace(".", ",");
  return currency.toUpperCase() === "EUR"
    ? `${formatted} €`
    : `${formatted} ${currency.toUpperCase()}`;
}

export function BookingHoldPanel({ hold, remainingSec, onReset }: BookingHoldPanelProps) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(hold.bookingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mt-8 border hairline-gold bg-void p-6 sm:p-8" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
            Estado de tu reserva:{" "}
            <span className="text-ivory">
              {hold.status === "held"
                ? "Apartada (esperando pago en Throne)"
                : hold.status === "confirmed"
                  ? "Confirmada"
                  : hold.status === "manual_review"
                    ? "Lo estoy revisando"
                    : "Expirada"}
            </span>
          </p>
          <h3 className="mt-1 font-display text-2xl text-ivory sm:text-3xl">
            {hold.sessionTitle} — {hold.slotDateAr} ({hold.slotTimeAr}{" "}
            {hold.hostLocationLabel || "mi hora"})
          </h3>
        </div>

        {hold.status === "held" && (
          <div className="inline-flex items-center gap-2 border hairline-gold bg-surface px-4 py-2 text-sm font-semibold text-gold tabular-nums">
            <Clock className="h-4 w-4" />
            <span>
              {String(Math.floor(remainingSec / 60)).padStart(2, "0")}:
              {String(remainingSec % 60).padStart(2, "0")}
            </span>
          </div>
        )}
      </div>

      {hold.status === "held" && (
        <div className="mt-6 space-y-5">
          <div className="border hairline-gold bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
              Tu código de reserva
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="border hairline-subtle bg-void px-4 py-2.5 font-mono text-2xl font-bold tracking-wider text-ivory">
                {hold.bookingCode}
              </code>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex min-h-[44px] items-center gap-2 border hairline-gold px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-gold hover:bg-elevated"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? "Copiado" : "Copiar código"}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 text-sm leading-relaxed text-mist">
            <p>
              <strong className="text-ivory">Artículo en Throne:</strong>{" "}
              {hold.throneItemName} ({formatAmount(hold.expectedAmountMinor, hold.expectedCurrency)})
            </p>
            <p>{hold.instructions}</p>
            <p className="text-xs">
              Si vence el reloj sin confirmación, el cupo se libera solo. Si te olvidás de pegar
              el código, lo reviso antes de confirmar nada.
            </p>
          </div>

          <a
            href={hold.throneItemUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[50px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63]"
          >
            <span>Abrir artículo en Throne</span>
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      )}

      {hold.status === "confirmed" && (
        <div className="mt-6 space-y-4">
          <p className="text-sm leading-relaxed text-ivory">
            Tu pago y la sesión quedaron confirmados. Ahora podés activar tu acceso personal con
            huella / Face ID en este dispositivo (sin acceso por correo) para guardar tu alias,
            Telegram, zona horaria y notas de límites.
          </p>
          <Link
            href={`/mi-acceso/?bookingId=${encodeURIComponent(hold.id)}&token=${encodeURIComponent(hold.statusToken)}`}
            className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63]"
          >
            <span>Activar mi acceso</span>
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {hold.status === "manual_review" && (
        <p className="mt-6 text-sm leading-relaxed text-ivory">
          {hold.skipInitialPayment
            ? "Ya pagaste el In1tial: no tenés que volver a pagarlo. Tu pedido quedó anotado para que yo confirme el horario."
            : "Recibimos un evento de Throne con alguna diferencia (código, artículo o importe). Lo estoy revisando yo."}
        </p>
      )}

      {hold.status === "expired" && (
        <div className="mt-6 space-y-4">
          <p className="text-sm leading-relaxed text-mist">
            Pasaron los 15 minutos sin confirmación y el cupo volvió a quedar disponible.
          </p>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[44px] items-center border hairline-gold px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-gold hover:bg-elevated"
          >
            Elegir otra franja
          </button>
        </div>
      )}
    </div>
  );
}
