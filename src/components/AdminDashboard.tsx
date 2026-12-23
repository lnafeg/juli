"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { CrownMonogram } from "./CrownMonogram";
import { AdminTodayView } from "./AdminTodayView";
import { AdminSessionsPanel } from "./AdminSessionsPanel";
import { AdminBookingsTab } from "./AdminBookingsTab";
import type { AdminException, AdminSessionType, AdminTemplate } from "./AdminScheduleTabs";
import {
  AdminManualClients,
  type AdminAuditRow,
  type AdminClientRow,
  type AdminManualPaymentRow,
} from "./AdminManualClients";
import { AdminVisualSchedule, type AdminHostSettings } from "./AdminVisualSchedule";
import { AdminAccessPanel } from "./AdminAccessPanel";
import { AdminSetupPanel } from "./AdminSetupPanel";
import { AdminTutorialPanel } from "./AdminTutorialPanel";
import { AdminLoginGate } from "./AdminLoginGate";
import {
  ADMIN_TAB_PATHS,
  ADMIN_TAB_TITLES,
  resolveAdminTabFromLocation,
  type AdminTabId,
} from "@/lib/admin-routes";
import type { SetupStatusDTO } from "@/server/setup-status";
import {
  formatOutboxChannel,
  formatOutboxError,
  isPlaceholderText,
} from "@/lib/admin-labels";

export interface AdminBooking {
  id: string;
  sessionTypeId: string;
  slotDateAr: string;
  slotStartUtc: string;
  status: string;
  codeHint: string | null;
  expectedItemName: string;
  expectedAmountMinor: number;
  expectedCurrency: string;
  throneGifterUsername: string | null;
  matchedAmountMinor: number | null;
  matchedCurrency: string | null;
  manualReviewReason: string | null;
  paymentSource?: "throne_webhook" | "manual_admin";
}

interface AdminOverview {
  adminEmail?: string;
  adminRole?: string;
  notificationsConfig?: {
    telegramConfigured: boolean;
    emailConfigured: boolean;
    anyConfigured: boolean;
  };
  setupStatus?: SetupStatusDTO;
  hostSettings: AdminHostSettings;
  sessionTypes: AdminSessionType[];
  templates: AdminTemplate[];
  exceptions: AdminException[];
  bookings: AdminBooking[];
  clients?: AdminClientRow[];
  manualPayments?: AdminManualPaymentRow[];
  auditLog?: AdminAuditRow[];
  outbox: Array<{
    id: string;
    channel: string;
    status: string;
    attempts: number;
    last_error: string | null;
  }>;
}

export function AdminDashboard({ initialTab = "today" }: { initialTab?: AdminTabId }) {
  const [tab, setTab] = useState<AdminTabId>(initialTab);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const tabRefs = useRef<Partial<Record<AdminTabId, HTMLButtonElement | null>>>({});

  const navigateTab = useCallback((nextTab: AdminTabId) => {
    setTab(nextTab);
    if (typeof window !== "undefined") {
      const targetPath = ADMIN_TAB_PATHS[nextTab];
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState(null, "", targetPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      const resolved = resolveAdminTabFromLocation(
        window.location.pathname,
        window.location.search,
        initialTab
      );
      setTab(resolved.tab);
      if (resolved.shouldNormalizeUrl) {
        window.history.replaceState(null, "", resolved.canonicalPath);
      }
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, [initialTab]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = `${ADMIN_TAB_TITLES[tab]} | Panel de Goddess Juli`;
  }, [tab]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/overview", { credentials: "include" });
      if (res.status === 401 || res.status === 403) {
        setAuthError(
          "Acceso exclusivo para Juli. Iniciá sesión con Google o con tu correo y contraseña autorizados."
        );
        setData(null);
        return;
      }
      if (!res.ok) throw new Error("overview_failed");
      setData((await res.json()) as AdminOverview);
    } catch {
      setAuthError("No se pudo conectar con el servidor. Intentá nuevamente en unos segundos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleBookingAction = async (id: string, action: string) => {
    setFeedback(null);
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const labels: Record<string, string> = {
        approve: "Reserva aprobada.",
        reject: "Reserva rechazada.",
        cancel: "Reserva cancelada.",
        complete: "Sesión marcada como completada.",
        no_show: "Reserva marcada como no se presentó.",
      };
      setFeedback(labels[action] || "Reserva actualizada.");
      await loadOverview();
    } else {
      setFeedback("No se pudo actualizar la reserva.");
    }
  };

  const handleRetryOutbox = async () => {
    const res = await fetch("/api/admin/outbox/retry", { method: "POST" });
    if (res.ok) {
      setFeedback("Se volvió a intentar enviar los avisos pendientes.");
      await loadOverview();
    } else {
      setFeedback("No se pudo reintentar el envío de avisos.");
    }
  };

  const notificationsConfigured = Boolean(data?.notificationsConfig?.anyConfigured);
  const pendingOutbox = useMemo(
    () =>
      data ? data.outbox.filter((o) => o.status === "pending" || o.status === "failed") : [],
    [data]
  );

  const reviewCount = useMemo(
    () =>
      data
        ? data.bookings.filter((b) => b.status === "manual_review" || b.status === "held").length
        : 0,
    [data]
  );

  const sessionsPendingCount = useMemo(
    () =>
      data
        ? data.sessionTypes.filter(
            (s) =>
              s.is_active === 0 ||
              isPlaceholderText(s.description) ||
              (s.require_throne_tribute !== 0 && isPlaceholderText(s.throne_item_name))
          ).length
        : 0,
    [data]
  );

  const [configSubTab, setConfigSubTab] = useState<"general" | "integrations">("general");
  const primaryGroup: "today" | "agenda" | "bookings" | "clients" | "setup" =
    tab === "sessions"
      ? "agenda"
      : tab === "access" || tab === "tutorial"
        ? "setup"
        : tab;

  const tabs: Array<{ id: "today" | "agenda" | "bookings" | "clients" | "setup"; label: string; count?: number }> = [
    { id: "today", label: "Hoy", count: reviewCount || undefined },
    { id: "agenda", label: "Agenda", count: sessionsPendingCount || undefined },
    { id: "bookings", label: "Reservas", count: reviewCount || undefined },
    { id: "clients", label: "Clientes", count: data?.clients?.length || undefined },
    { id: "setup", label: "Configuración" },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (currentIdx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;

    e.preventDefault();
    const nextTab = tabs[nextIdx].id;
    navigateTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  return (
    <main
      id={data ? undefined : "contenido-principal"}
      tabIndex={data ? undefined : -1}
      className="mx-auto max-w-6xl px-5 py-10 text-ivory focus:outline-none sm:px-8"
    >

      <header className="flex flex-wrap items-center justify-between gap-4 border-b hairline-gold pb-6">
        <div className="flex items-center gap-4">
          <CrownMonogram className="h-10 w-10 shrink-0 text-gold" />
          <div>
            <Link
              href="/"
              className="text-xs text-gold underline-offset-4 hover:underline"
            >
              ← Sitio público
            </Link>
            <h1 className="font-display text-4xl font-medium leading-none text-ivory">
              Panel de Juli
            </h1>
            {data?.adminEmail && (
              <p className="mt-1 text-xs text-mist">Sesión iniciada: {data.adminEmail}</p>
            )}
          </div>
        </div>

        {data && (
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex min-h-[44px] items-center gap-2 border hairline-gold px-4 text-sm text-gold hover:bg-elevated"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Actualizar</span>
          </button>
        )}
      </header>

      {/* Estado honesto de avisos automáticos (en Hoy ya se muestra dentro del encabezado) */}
      {data && tab !== "today" && (
        <div className="mt-5 border-b hairline-subtle pb-4 text-sm">
          {!notificationsConfigured ? (
            <p className="text-mist">
              Avisos automáticos no configurados: revisá las reservas en este panel.
            </p>
          ) : pendingOutbox.length > 0 ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-ivory">
                  {pendingOutbox.length === 1
                    ? "Hay 1 aviso pendiente de envío."
                    : `Hay ${pendingOutbox.length} avisos pendientes de envío.`}
                </p>
                <button
                  type="button"
                  onClick={handleRetryOutbox}
                  className="min-h-[44px] border hairline-gold px-4 text-xs font-medium text-gold hover:bg-elevated"
                >
                  Reintentar envíos
                </button>
              </div>
              <ul className="space-y-1 text-xs text-mist">
                {pendingOutbox.slice(0, 3).map((item) => (
                  <li key={item.id}>
                    {formatOutboxChannel(item.channel)} — {formatOutboxError(item.last_error)}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-mist">
              Avisos automáticos activos
              {data.notificationsConfig?.telegramConfigured ? " (Telegram)" : ""}
              {data.notificationsConfig?.emailConfigured ? " (Correo)" : ""}.
            </p>
          )}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-5 border-l-2 border-gold bg-surface/80 px-4 py-3 text-sm text-ivory"
        >
          {feedback}
        </div>
      )}

      {loading && !data ? (
        <p className="mt-8 text-sm text-mist">Cargando tu panel…</p>
      ) : authError ? (
        <AdminLoginGate authError={authError} onAuthenticated={loadOverview} />
      ) : data ? (
        <>
          <div
            role="tablist"
            aria-label="Secciones del panel"
            className="mt-6 flex flex-wrap gap-1 border-b hairline-subtle"
          >
            {tabs.map((item, idx) => {
              const selected = primaryGroup === item.id;
              return (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => navigateTab(item.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm transition-colors ${
                    selected
                      ? "border-gold font-medium text-ivory"
                      : "border-transparent text-mist hover:border-white/25 hover:text-ivory"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs tabular-nums ${
                        selected ? "text-gold" : "text-mist"
                      }`}
                    >
                      ({item.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sub-navegación compacta solo dentro de Agenda y Configuración */}
          {primaryGroup === "agenda" && (
            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Vista de Agenda">
              <button
                type="button"
                aria-pressed={tab === "agenda"}
                onClick={() => navigateTab("agenda")}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "agenda"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Fechas abiertas
              </button>
              <button
                type="button"
                aria-pressed={tab === "sessions"}
                onClick={() => navigateTab("sessions")}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "sessions"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Mis sesiones{sessionsPendingCount > 0 ? ` (${sessionsPendingCount})` : ""}
              </button>
            </div>
          )}

          {primaryGroup === "setup" && (
            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Secciones de Configuración">
              <button
                type="button"
                aria-pressed={tab === "setup" && configSubTab === "general"}
                onClick={() => {
                  setConfigSubTab("general");
                  navigateTab("setup");
                }}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "setup" && configSubTab === "general"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Mi zona y datos
              </button>
              <button
                type="button"
                aria-pressed={tab === "setup" && configSubTab === "integrations"}
                onClick={() => {
                  setConfigSubTab("integrations");
                  navigateTab("setup");
                }}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "setup" && configSubTab === "integrations"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Integraciones
              </button>
              <button
                type="button"
                aria-pressed={tab === "access"}
                onClick={() => navigateTab("access")}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "access"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Accesos
              </button>
              <button
                type="button"
                aria-pressed={tab === "tutorial"}
                onClick={() => navigateTab("tutorial")}
                className={`min-h-[42px] border px-4 text-xs font-medium ${
                  tab === "tutorial"
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Guía rápida
              </button>
            </div>
          )}

          <div
            id="contenido-principal"
            className="focus:outline-none"
            tabIndex={-1}
          >
            <div
              id={`panel-${tab}`}
              role="tabpanel"
              aria-labelledby={`tab-${tab}`}
            >
              {tab === "today" && (
                <AdminTodayView
                  hostSettings={data.hostSettings}
                  sessionTypes={data.sessionTypes}
                  exceptions={data.exceptions}
                  bookings={data.bookings}
                  notificationsConfigured={notificationsConfigured}
                  setupStatus={data.setupStatus}
                  onBookingAction={handleBookingAction}
                  onNavigate={(next) => navigateTab(next)}
                />
              )}

              {tab === "agenda" && (
                <AdminVisualSchedule
                  hostSettings={data.hostSettings}
                  sessionTypes={data.sessionTypes}
                  templates={data.templates}
                  exceptions={data.exceptions}
                  bookings={data.bookings}
                  onBookingAction={handleBookingAction}
                  onFeedback={setFeedback}
                  onRefresh={loadOverview}
                  onGoToSessions={() => navigateTab("sessions")}
                  onGoToSettings={() => {
                    setConfigSubTab("general");
                    navigateTab("setup");
                  }}
                />
              )}

              {tab === "bookings" && (
                <AdminBookingsTab
                  bookings={data.bookings}
                  hostTimezone={data.hostSettings.hostTimezone}
                  onBookingAction={handleBookingAction}
                  onGoToClients={() => navigateTab("clients")}
                />
              )}

              {tab === "clients" && (
                <AdminManualClients
                  hostTimezone={data.hostSettings.hostTimezone}
                  hostLocationLabel={data.hostSettings.hostLocationLabel}
                  sessionTypes={data.sessionTypes}
                  exceptions={data.exceptions}
                  clients={data.clients ?? []}
                  manualPayments={data.manualPayments ?? []}
                  onFeedback={setFeedback}
                  onRefresh={loadOverview}
                />
              )}

              {tab === "sessions" && (
                <AdminSessionsPanel
                  sessionTypes={data.sessionTypes}
                  onFeedback={setFeedback}
                  onRefresh={loadOverview}
                  onGoToAgenda={() => navigateTab("agenda")}
                />
              )}

              {tab === "setup" && data.setupStatus && (
                <AdminSetupPanel
                  setupStatus={data.setupStatus}
                  hostSettings={data.hostSettings}
                  section={configSubTab}
                  onChangeSection={setConfigSubTab}
                  onNavigate={(next) => navigateTab(next)}
                  onFeedback={setFeedback}
                  onRefresh={loadOverview}
                />
              )}

              {tab === "access" && (
                <AdminAccessPanel
                  currentAdminEmail={data.adminEmail}
                  auditLog={data.auditLog ?? []}
                  onFeedback={setFeedback}
                />
              )}

              {tab === "tutorial" && (
                <AdminTutorialPanel onNavigate={(next) => navigateTab(next)} />
              )}
            </div>
          </div>
        </>
      ) : null}
    </main>
  );
}
