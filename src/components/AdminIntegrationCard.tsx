"use client";

import React, { useState } from "react";
import { Check, ChevronDown, Copy, Lock } from "lucide-react";
import type { IntegrationGuide } from "@/lib/admin-settings-guides";
import type { AutomationHealthItem } from "@/server/setup-status";

interface AdminIntegrationCardProps {
  guide: IntegrationGuide;
  siteUrl: string;
  varStatus: Record<string, boolean>;
  automation?: AutomationHealthItem;
  testing: boolean;
  onSafeTest?: (channel: "telegram" | "email") => void;
  onFeedback: (msg: string) => void;
}

function badgeClass(statusLabel: string, working: boolean): string {
  if (working || statusLabel === "Funcionando" || statusLabel === "Listo") {
    return "border-gold text-gold";
  }
  if (statusLabel === "Configurada, falta probar") {
    return "border-ivory/40 text-ivory";
  }
  return "hairline-subtle text-mist";
}

function formatTestDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

export function AdminIntegrationCard({
  guide,
  siteUrl,
  varStatus,
  automation,
  testing,
  onSafeTest,
  onFeedback,
}: AdminIntegrationCardProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyValue = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onFeedback(`${label} copiado.`);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onFeedback("No se pudo copiar automáticamente.");
    }
  };

  const configuredCount = guide.vars.filter((v) => varStatus[v.name]).length;
  const allConfigured = configuredCount === guide.vars.length;
  const statusLabel = automation
    ? automation.statusLabel
    : allConfigured
      ? "Listo"
      : `${configuredCount} de ${guide.vars.length} listas`;
  const isWorking = automation ? automation.status === "working" : allConfigured;
  const canTest = guide.badgeChannel === "telegram" || guide.badgeChannel === "email";
  const testedLabel = formatTestDate(automation?.lastVerifiedAt ?? null);

  return (
    <article className="border hairline-subtle bg-surface/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[240px] flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h4 className="font-display text-2xl font-medium text-ivory">{guide.title}</h4>
            <span className={`border px-2.5 py-0.5 text-xs ${badgeClass(statusLabel, isWorking)}`}>
              {statusLabel}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-mist">{guide.summary}</p>
          {testedLabel && (
            <p className="text-xs text-gold">Última verificación correcta: {testedLabel}</p>
          )}
          {automation?.lastErrorLabel && (
            <p className="text-xs text-[#fca5a5]">{automation.lastErrorLabel}</p>
          )}
        </div>

        {canTest && onSafeTest && (
          <button
            type="button"
            disabled={!automation?.configured || testing}
            onClick={() => onSafeTest(guide.badgeChannel as "telegram" | "email")}
            className={`min-h-[44px] border px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
              automation?.configured
                ? "border-gold text-gold hover:bg-elevated"
                : "hairline-subtle text-mist"
            }`}
          >
            {testing
              ? "Probando…"
              : guide.badgeChannel === "telegram"
                ? "Probar Telegram"
                : "Probar correo"}
          </button>
        )}
      </div>

      {/* URLs copiables (ej. Webhook de Throne, origen OAuth) */}
      {guide.endpoints && guide.endpoints.length > 0 && (
        <div className="mt-4 space-y-2 border-t hairline-subtle pt-4">
          {guide.endpoints.map((ep) => {
            const val = ep.valueFromHost(siteUrl);
            const k = `${guide.id}:${ep.label}`;
            return (
              <div
                key={ep.label}
                className="flex flex-wrap items-center justify-between gap-2 bg-void/80 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-mist">{ep.label}</p>
                  <code className="block break-all font-mono text-xs text-ivory">{val}</code>
                </div>
                <button
                  type="button"
                  onClick={() => void copyValue(k, val, ep.label)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 border hairline-gold px-3 text-xs text-gold hover:bg-elevated"
                >
                  {copiedKey === k ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === k ? "Copiado" : "Copiar"}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Variables de Cloudflare Pages (solo nombre + estado, nunca valores secretos) */}
      <ul className="mt-4 divide-y divide-white/10 border-t hairline-subtle">
        {guide.vars.map((v) => {
          const isSet = Boolean(varStatus[v.name]);
          const k = `var:${guide.id}:${v.name}`;
          return (
            <li key={v.name} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div className="min-w-[220px] flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-ivory">{v.name}</code>
                  {v.secret && (
                    <span className="inline-flex items-center gap-1 text-mist">
                      <Lock className="h-3 w-3" aria-hidden="true" /> Secreta
                    </span>
                  )}
                  <span
                    className={`border px-1.5 py-0.5 ${
                      isSet ? "border-gold/70 text-gold" : "hairline-subtle text-mist"
                    }`}
                  >
                    {isSet ? "Cargada" : "Pendiente"}
                  </span>
                </div>
                <p className="text-mist">
                  {v.label} — {v.note}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyValue(k, v.name, v.name)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 border hairline-subtle px-2.5 text-xs text-mist hover:border-gold hover:text-gold"
              >
                {copiedKey === k ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === k ? "Copiado" : "Copiar nombre"}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {guide.warning && (
        <p className="mt-3 border-l-2 border-gold/60 pl-3 text-xs text-ivory/85">{guide.warning}</p>
      )}

      {/* Tutorial plegable estilo AsistentesIA */}
      <details className="group mt-4 border-t hairline-subtle pt-3">
        <summary className="flex min-h-[42px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-gold hover:text-ivory">
          <span>¿Cómo conseguirlo? (paso a paso)</span>
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ivory/90">
          {guide.steps.map((step, idx) => (
            <li key={idx}>{step}</li>
          ))}
        </ol>
      </details>
    </article>
  );
}
