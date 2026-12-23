"use client";

import React, { useState } from "react";
import type { ReadinessItem, SetupStatusDTO } from "@/server/setup-status";
import type { AdminTabId } from "@/lib/admin-routes";

interface AdminSetupPanelProps {
  setupStatus: SetupStatusDTO;
  onNavigate: (tab: AdminTabId) => void;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

function statusBadgeClass(statusLabel: string, ready: boolean): string {
  if (ready || statusLabel === "Funcionando" || statusLabel === "Listo") {
    return "border-gold text-gold";
  }
  if (statusLabel === "Configurada, falta probar" || statusLabel === "Se invita en producción") {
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

export function AdminSetupPanel({
  setupStatus,
  onNavigate,
  onFeedback,
  onRefresh,
}: AdminSetupPanelProps) {
  const [testingChannel, setTestingChannel] = useState<"telegram" | "email" | null>(null);

  const handleSafeTest = async (channel: "telegram" | "email") => {
    setTestingChannel(channel);
    try {
      const res = await fetch("/api/admin/automations/test", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo completar la prueba de conexión.");
      } else {
        onFeedback(json.message || "Prueba completada.");
      }
      await onRefresh();
    } catch {
      onFeedback("No se pudo conectar con el servidor para ejecutar la prueba.");
    } finally {
      setTestingChannel(null);
    }
  };

  const tabButtonLabel: Record<"agenda" | "sessions" | "access" | "tutorial", string> = {
    agenda: "Ir a Agenda",
    sessions: "Ir a Sesiones y tributo",
    access: "Ir a Accesos",
    tutorial: "Ver Tutorial",
  };

  const manualItems = setupStatus.readiness.filter((i) => i.group === "manual");
  const publicAutoItems = setupStatus.readiness.filter((i) => i.group === "public_auto");

  const renderReadinessRow = (item: ReadinessItem) => (
    <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4 text-sm">
      <div className="min-w-[240px] flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-medium text-ivory">{item.label}</span>
          <span
            className={`border px-2 py-0.5 text-xs ${statusBadgeClass(item.statusLabel, item.ready)}`}
          >
            {item.statusLabel}
          </span>
          <span className="text-xs text-gold/90">Resuelve: {item.owner}</span>
        </div>
        <p className="text-xs leading-relaxed text-mist">{item.detail}</p>
      </div>
      {item.targetTab && (
        <button
          type="button"
          onClick={() => onNavigate(item.targetTab!)}
          className="min-h-[44px] border-b border-gold px-2 text-sm text-gold hover:text-ivory"
        >
          {tabButtonLabel[item.targetTab]}
        </button>
      )}
    </li>
  );

  return (
    <div className="mt-8 space-y-10">
      {/* Encabezado de modo actual */}
      <section aria-labelledby="setup-mode-heading" className="border-b hairline-gold pb-6">
        <p className="text-sm text-gold">
          Entorno actual: {setupStatus.environmentKind === "production" ? "Producción" : "Pruebas"} ·{" "}
          {setupStatus.siteHost}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-4">
          <h2 id="setup-mode-heading" className="font-display text-4xl font-medium text-ivory">
            {setupStatus.modeLabel}
          </h2>
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm tabular-nums text-gold">
              {setupStatus.readyCount} de {setupStatus.totalCount} listas
            </span>
            <button
              type="button"
              onClick={() => onNavigate("tutorial")}
              className="min-h-[44px] border hairline-gold px-4 text-sm font-medium text-gold hover:bg-elevated"
            >
              Ver tutorial paso a paso
            </button>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ivory/90">
          Ya podés usar el panel de forma manual: liberar fechas en Agenda, revisar y aprobar
          reservas, anotar clientes que pagaron fuera del sistema (con cita o saldo) y consultar todo
          desde acá.
        </p>

        {setupStatus.missingNotices.length > 0 && (
          <div className="mt-4 border-l-2 border-gold/70 bg-surface/60 px-4 py-3 text-sm">
            <p className="font-medium text-gold">Qué no llega solo mientras falte configurar:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-mist">
              {setupStatus.missingNotices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 1A. Para trabajar manualmente */}
      <section aria-labelledby="manual-heading" className="space-y-4">
        <div className="border-b hairline-subtle pb-2">
          <h3 id="manual-heading" className="font-display text-3xl text-ivory">
            Para trabajar manualmente
          </h3>
          <p className="mt-1 text-sm text-mist">
            Lo mínimo para empezar a usar el panel y mostrar fechas reales en la web.
          </p>
        </div>
        <ul className="divide-y divide-white/10">{manualItems.map(renderReadinessRow)}</ul>
      </section>

      {/* 1B. Para abrir y automatizar al público */}
      <section aria-labelledby="public-auto-heading" className="space-y-4 border-t hairline-subtle pt-6">
        <div className="border-b hairline-subtle pb-2">
          <h3 id="public-auto-heading" className="font-display text-3xl text-ivory">
            Para abrir y automatizar al público
          </h3>
          <p className="mt-1 text-sm text-mist">
            Integraciones opcionales que agilizan avisos y confirmaciones cuando estén listas.
          </p>
        </div>
        <ul className="divide-y divide-white/10">{publicAutoItems.map(renderReadinessRow)}</ul>
      </section>

      {/* 2. Automatizaciones y pruebas seguras */}
      <section aria-labelledby="automations-heading" className="space-y-4 border-t hairline-gold pt-6">
        <div>
          <h3 id="automations-heading" className="font-display text-3xl text-ivory">
            Pruebas seguras de conexión
          </h3>
          <p className="mt-1 text-sm text-mist">
            Las pruebas de Telegram y correo no crean reservas falsas ni tocan datos de clientes.
          </p>
        </div>

        <ul className="divide-y divide-white/10">
          {setupStatus.automations.map((auto) => {
            const testedLabel = formatTestDate(auto.lastVerifiedAt);
            const canTest = auto.channel === "telegram" || auto.channel === "email";
            const isBusy = testingChannel === auto.channel;
            return (
              <li
                key={auto.channel}
                className="flex flex-wrap items-start justify-between gap-4 py-5 text-sm"
              >
                <div className="min-w-[240px] flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-display text-2xl text-ivory">{auto.label}</span>
                    <span
                      className={`border px-2.5 py-0.5 text-xs ${statusBadgeClass(
                        auto.statusLabel,
                        auto.status === "working"
                      )}`}
                    >
                      {auto.statusLabel}
                    </span>
                  </div>
                  <p className="text-mist">{auto.description}</p>
                  {testedLabel && (
                    <p className="text-xs text-gold">Última verificación correcta: {testedLabel}</p>
                  )}
                  {auto.lastErrorLabel && (
                    <p className="text-xs text-[#fca5a5]">{auto.lastErrorLabel}</p>
                  )}
                </div>

                {canTest ? (
                  <button
                    type="button"
                    disabled={!auto.configured || isBusy}
                    onClick={() => void handleSafeTest(auto.channel as "telegram" | "email")}
                    className={`min-h-[44px] border px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
                      auto.configured
                        ? "border-gold text-gold hover:bg-elevated"
                        : "hairline-subtle text-mist"
                    }`}
                  >
                    {isBusy
                      ? "Probando…"
                      : auto.channel === "telegram"
                        ? "Probar Telegram"
                        : "Probar correo"}
                  </button>
                ) : (
                  <span className="py-2 text-xs text-mist">
                    Se valida con compra real en Throne
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 3. Recuperación manual sin correo */}
      <section aria-labelledby="recovery-heading" className="border-l-2 border-gold/70 bg-surface/60 px-5 py-4 text-sm">
        <h3 id="recovery-heading" className="font-display text-2xl text-ivory">
          Recuperación de acceso sin correo automático
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-mist">
          <li>
            <strong className="text-ivory">Juli:</strong> entra siempre con Google. Si pierde
            acceso, Antonio le genera una invitación nueva desde{" "}
            <button
              type="button"
              onClick={() => onNavigate("access")}
              className="text-gold underline underline-offset-2 hover:text-ivory"
            >
              Accesos
            </button>
            .
          </li>
          <li>
            <strong className="text-ivory">Clientes:</strong> si alguien pierde su dispositivo,
            Juli o Antonio le generan un enlace de reclamación de un solo uso desde{" "}
            <button
              type="button"
              onClick={() => onNavigate("clients")}
              className="text-gold underline underline-offset-2 hover:text-ivory"
            >
              Clientes
            </button>
            .
          </li>
        </ul>
      </section>

      {/* 4. Bloque técnico plegado solo para Antonio */}
      <details className="border-t hairline-subtle pt-5">
        <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-medium text-gold hover:text-ivory">
          Detalles técnicos para Antonio
        </summary>
        <div className="mt-4 space-y-5 text-sm">
          <p className="text-xs leading-relaxed text-mist">
            Las claves y tokens nunca se escriben en este panel, en el código ni en el chat. Solo se
            guardan como secretos de Cloudflare Pages, separados entre pruebas (preview) y
            producción. Acá únicamente se muestra si cada servicio está configurado o no, nunca su
            valor.
          </p>

          <ol className="divide-y divide-white/10">
            {setupStatus.productionBlockers.map((blocker, idx) => (
              <li key={blocker.id} className="flex items-start gap-3 py-3">
                <span className="mt-0.5 text-xs tabular-nums text-gold">{idx + 1}.</span>
                <div>
                  <p className="font-medium text-ivory">{blocker.label}</p>
                  <p className="text-xs leading-relaxed text-mist">{blocker.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </details>
    </div>
  );
}
