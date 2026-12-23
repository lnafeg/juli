"use client";

import React, { useEffect, useState } from "react";
import type { SetupStatusDTO } from "@/server/setup-status";
import type { AdminTabId } from "@/lib/admin-routes";
import { INTEGRATION_GUIDES } from "@/lib/admin-settings-guides";
import type { AdminHostSettings } from "./AdminVisualSchedule";
import { AdminIntegrationCard } from "./AdminIntegrationCard";
import { TimezoneSelect } from "./TimezoneSelect";

interface AdminSetupPanelProps {
  setupStatus: SetupStatusDTO;
  hostSettings: AdminHostSettings;
  onNavigate: (tab: AdminTabId) => void;
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminSetupPanel({
  setupStatus,
  hostSettings,
  onNavigate,
  onFeedback,
  onRefresh,
}: AdminSetupPanelProps) {
  const [testingChannel, setTestingChannel] = useState<"telegram" | "email" | null>(null);
  const [locationLabel, setLocationLabel] = useState(hostSettings.hostLocationLabel);
  const [hostTimezone, setHostTimezone] = useState(hostSettings.hostTimezone);
  const [travelNotice, setTravelNotice] = useState(hostSettings.travelNotice || "");
  const [savingHost, setSavingHost] = useState(false);

  useEffect(() => {
    setLocationLabel(hostSettings.hostLocationLabel);
    setHostTimezone(hostSettings.hostTimezone);
    setTravelNotice(hostSettings.travelNotice || "");
  }, [hostSettings.hostLocationLabel, hostSettings.hostTimezone, hostSettings.travelNotice]);

  const handleSaveHostSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHost(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostLocationLabel: locationLabel.trim(),
          hostTimezone,
          travelNotice: travelNotice.trim(),
        }),
      });
      if (!res.ok) {
        onFeedback("No se pudieron guardar tus datos.");
        return;
      }
      onFeedback("Tus datos de zona y aviso quedaron guardados.");
      await onRefresh();
    } catch {
      onFeedback("Error de conexión al guardar.");
    } finally {
      setSavingHost(false);
    }
  };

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
      onFeedback(
        !res.ok || !json.ok
          ? json.error || "No se pudo completar la prueba de conexión."
          : json.message || "Prueba completada."
      );
      await onRefresh();
    } catch {
      onFeedback("No se pudo conectar con el servidor para ejecutar la prueba.");
    } finally {
      setTestingChannel(null);
    }
  };

  const siteUrl = `https://${setupStatus.siteHost}`;
  const checklistManual = setupStatus.readiness.filter((i) => i.group === "manual");
  const tabButtonLabel: Record<"agenda" | "sessions" | "access" | "tutorial", string> = {
    agenda: "Ir a Agenda",
    sessions: "Ir a Sesiones y tributo",
    access: "Ir a Accesos",
    tutorial: "Ver Tutorial",
  };

  return (
    <div className="mt-8 space-y-10">
      {/* Encabezado general */}
      <section aria-labelledby="config-heading" className="border-b hairline-gold pb-6">
        <p className="text-sm text-gold">
          Entorno: {setupStatus.environmentKind === "production" ? "Producción" : "Pruebas"} ·{" "}
          {setupStatus.siteHost}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-4">
          <h2 id="config-heading" className="font-display text-4xl font-medium text-ivory">
            Configuración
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
              Ver tutorial del panel
            </button>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ivory/90">
          Acá manejás tus datos visibles y ves el estado de cada integración junto con el paso a
          paso para conseguir sus claves. Podés trabajar todo a mano mientras terminás de conectar
          las automatizaciones.
        </p>
      </section>

      {/* 1. Datos públicos editables de Juli */}
      <section aria-labelledby="host-vars-heading" className="space-y-4">
        <div className="border-b hairline-subtle pb-2">
          <h3 id="host-vars-heading" className="font-display text-3xl text-ivory">
            Tus datos de agenda
          </h3>
          <p className="mt-1 text-sm text-mist">
            Se muestran en tu agenda pública y se aplican a las fechas nuevas que abras.
          </p>
        </div>

        <form onSubmit={handleSaveHostSettings} className="space-y-4 border hairline-subtle bg-surface/50 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs text-mist">
              Cómo aparece tu ubicación
              <input
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="Ej. Argentina, Madrid, De viaje"
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Tu zona horaria habitual
              <TimezoneSelect value={hostTimezone} onChange={setHostTimezone} />
            </label>
          </div>
          <label className="block text-xs text-mist">
            Aviso breve en la agenda (opcional)
            <input
              value={travelNotice}
              onChange={(e) => setTravelNotice(e.target.value)}
              placeholder="Ej. Esta semana estoy en horario de Madrid"
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <button
            type="submit"
            disabled={savingHost}
            className="min-h-[44px] bg-crimson px-6 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            {savingHost ? "Guardando…" : "Guardar mis datos"}
          </button>
        </form>
      </section>

      {/* 2. Checklist rápido */}
      <section aria-labelledby="basics-heading" className="space-y-3 border-t hairline-subtle pt-6">
        <h3 id="basics-heading" className="font-display text-3xl text-ivory">
          Lo básico para empezar
        </h3>
        <ul className="divide-y divide-white/10">
          {checklistManual.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-4 text-sm">
              <div className="min-w-[240px] flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-medium text-ivory">{item.label}</span>
                  <span
                    className={`border px-2 py-0.5 text-xs ${
                      item.ready ? "border-gold text-gold" : "hairline-subtle text-mist"
                    }`}
                  >
                    {item.statusLabel}
                  </span>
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
          ))}
        </ul>
      </section>

      {/* 3. Variables e integraciones con tutorial paso a paso */}
      <section aria-labelledby="integrations-heading" className="space-y-4 border-t hairline-gold pt-6">
        <div>
          <h3 id="integrations-heading" className="font-display text-3xl text-ivory">
            Variables e integraciones
          </h3>
          <p className="mt-1 text-sm text-mist">
            Por seguridad, las claves secretas nunca se pegan acá ni en el chat: se cargan cifradas
            en Cloudflare Pages (Production). Cada tarjeta muestra si está cargada y cómo
            conseguirla paso a paso.
          </p>
        </div>

        <div className="space-y-5">
          {INTEGRATION_GUIDES.map((guide) => {
            const automation = guide.badgeChannel
              ? setupStatus.automations.find((a) => a.channel === guide.badgeChannel)
              : undefined;
            const testing = guide.badgeChannel === testingChannel;
            return (
              <AdminIntegrationCard
                key={guide.id}
                guide={guide}
                siteUrl={siteUrl}
                varStatus={setupStatus.varStatus || {}}
                automation={automation}
                testing={testing}
                onSafeTest={
                  guide.badgeChannel === "telegram" || guide.badgeChannel === "email"
                    ? (ch) => void handleSafeTest(ch)
                    : undefined
                }
                onFeedback={onFeedback}
              />
            );
          })}
        </div>
      </section>

      {/* 4. Recuperación de acceso sin correo */}
      <section aria-labelledby="recovery-heading" className="border-l-2 border-gold/70 bg-surface/60 px-5 py-4 text-sm">
        <h3 id="recovery-heading" className="font-display text-2xl text-ivory">
          Recuperación de acceso sin correo automático
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-mist">
          <li>
            <strong className="text-ivory">Tu acceso:</strong> entrás siempre con tu cuenta de
            Google. Los permisos e invitaciones se administran desde{" "}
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
            <strong className="text-ivory">Clientes:</strong> si alguien pierde su dispositivo, le
            generás un enlace de un solo uso desde{" "}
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
    </div>
  );
}
