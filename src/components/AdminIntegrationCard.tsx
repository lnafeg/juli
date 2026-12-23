"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { IntegrationGuide } from "@/lib/admin-settings-guides";
import type { AutomationHealthItem } from "@/server/setup-status";

interface AdminIntegrationCardProps {
  guide: IntegrationGuide;
  siteUrl: string;
  automation?: AutomationHealthItem;
  testing: boolean;
  onSafeTest?: (channel: "telegram" | "email") => void;
  onFeedback: (msg: string) => void;
}

export function AdminIntegrationCard({
  guide,
  siteUrl,
  automation,
  testing,
  onSafeTest,
  onFeedback,
}: AdminIntegrationCardProps) {
  const [copied, setCopied] = useState(false);

  const connected = Boolean(automation?.configured);
  const canTest = guide.id === "telegram" || guide.id === "email";
  const webhookUrl = `${siteUrl}/api/webhooks/throne`;

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      onFeedback("URL del webhook copiada.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onFeedback("No se pudo copiar automáticamente.");
    }
  };

  return (
    <article className="border hairline-subtle bg-surface/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[220px] flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="font-display text-2xl font-medium text-ivory">{guide.title}</h4>
            <span
              className={`border px-2.5 py-0.5 text-xs ${
                connected ? "border-gold text-gold" : "hairline-subtle text-mist"
              }`}
            >
              {connected ? "Conectado" : "No conectado"}
            </span>
          </div>
          <p className="text-sm text-mist">
            {guide.id === "telegram" && connected
              ? "Avisos por Telegram: conectado a Antonio (prueba). Cuando Juli entre, deberá abrir @goddess_juli_avisos_bot, pulsar Iniciar y cambiar el destino a su chat."
              : guide.summary}
          </p>
          {automation?.lastErrorLabel && (
            <p className="text-xs text-[#fca5a5]">{automation.lastErrorLabel}</p>
          )}
        </div>

        {canTest && onSafeTest && (
          <button
            type="button"
            disabled={!connected || testing}
            onClick={() => onSafeTest(guide.id as "telegram" | "email")}
            className={`min-h-[44px] border px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
              connected
                ? "border-gold text-gold hover:bg-elevated"
                : "hairline-subtle text-mist"
            }`}
          >
            {testing
              ? "Probando…"
              : guide.id === "telegram"
                ? "Probar Telegram"
                : "Probar correo"}
          </button>
        )}
      </div>

      {guide.id === "throne" && guide.webhookHint && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t hairline-subtle pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-gold">{guide.webhookHint}</p>
            <code className="mt-0.5 block break-all font-mono text-xs text-ivory">{webhookUrl}</code>
          </div>
          <button
            type="button"
            onClick={() => void copyWebhook()}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 border hairline-gold px-4 text-xs text-gold hover:bg-elevated"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copiado" : "Copiar"}</span>
          </button>
        </div>
      )}
    </article>
  );
}
