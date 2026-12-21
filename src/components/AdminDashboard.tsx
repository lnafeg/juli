"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import {
  AdminScheduleTabs,
  type AdminException,
  type AdminSessionType,
  type AdminTemplate,
} from "./AdminScheduleTabs";
import {
  AdminManualClients,
  type AdminAuditRow,
  type AdminClientRow,
  type AdminManualPaymentRow,
} from "./AdminManualClients";
import { AdminVisualSchedule, type AdminHostSettings } from "./AdminVisualSchedule";
import { AdminAccessPanel } from "./AdminAccessPanel";
import { AdminLoginGate } from "./AdminLoginGate";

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

export function AdminDashboard() {
  const [tab, setTab] = useState<"schedule" | "bookings" | "clients" | "sessions" | "access">(
    "schedule"
  );
  const [data, setData] = useState<AdminOverview | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/overview", { credentials: "include" });
      if (res.status === 401 || res.status === 403) {
        setAuthError(
          "Acceso exclusivo para Juli. Para entrar al panel, iniciá sesión primero con tu cuenta autorizada en Cloudflare Access y luego recargá esta página. Si ya iniciaste sesión y seguís viendo este aviso, verificá que tu email esté habilitado en la política de Access."
        );
        setData(null);
        return;
      }
      if (!res.ok) throw new Error("overview_failed");
      setData((await res.json()) as AdminOverview);
    } catch {
      setAuthError("No se pudo conectar con /api/admin/overview.");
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
      setFeedback(`Reserva ${id} actualizada (${action}).`);
      await loadOverview();
    } else {
      setFeedback("No se pudo actualizar la reserva.");
    }
  };

  const handleRetryOutbox = async () => {
    const res = await fetch("/api/admin/outbox/retry", { method: "POST" });
    if (res.ok) {
      setFeedback("Reintento de notificaciones ejecutado.");
      await loadOverview();
    }
  };

  const pendingOutboxCount = data
    ? data.outbox.filter((o) => o.status === "pending" || o.status === "failed").length
    : 0;

  return (
    <main className="mx-auto max-w-7xl px-5 py-12 text-ivory sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline-subtle pb-6">
        <div>
          <Link href="/" className="text-xs uppercase tracking-[0.16em] text-gold hover:underline">
            ← Sitio público
          </Link>
          <h1 className="mt-2 font-display text-4xl font-medium">Panel de Juli</h1>
          {data?.adminEmail && <p className="text-xs text-mist">Sesión: {data.adminEmail}</p>}
        </div>

        {data && (
          <div className="flex flex-wrap items-center gap-2">
            {pendingOutboxCount > 0 && (
              <button
                type="button"
                onClick={handleRetryOutbox}
                className="inline-flex min-h-[42px] items-center border border-crimson-bright/60 bg-crimson/15 px-4 text-xs font-medium text-ivory hover:bg-crimson/25"
              >
                Reintentar {pendingOutboxCount} aviso{pendingOutboxCount === 1 ? "" : "s"} pendiente{pendingOutboxCount === 1 ? "" : "s"}
              </button>
            )}
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex min-h-[42px] items-center gap-2 border hairline-gold px-4 text-xs text-gold hover:bg-elevated"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Actualizar</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div role="status" className="mt-5 border hairline-gold bg-surface px-4 py-3 text-sm">
          {feedback}
        </div>
      )}

      {loading && !data ? (
        <p className="mt-8 text-sm text-mist">Cargando panel...</p>
      ) : authError ? (
        <AdminLoginGate authError={authError} onAuthenticated={loadOverview} />
      ) : data ? (
        <>
          <div className="mt-6 flex flex-wrap gap-2 border-b hairline-subtle pb-4">
            {(
              [
                ["schedule", "Agenda y zonas"],
                ["bookings", "Reservas y revisión manual"],
                ["clients", "Clientes manuales"],
                ["sessions", "Tipos de sesión y Throne"],
                ["access", "Accesos e invitaciones"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`min-h-[42px] border px-4 text-xs font-semibold uppercase tracking-[0.12em] ${
                  tab === key
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "schedule" && (
            <AdminVisualSchedule
              hostSettings={data.hostSettings}
              sessionTypes={data.sessionTypes}
              templates={data.templates}
              exceptions={data.exceptions}
              bookings={data.bookings}
              onBookingAction={handleBookingAction}
              onFeedback={setFeedback}
              onRefresh={loadOverview}
            />
          )}

          {tab === "bookings" && (
            <section className="mt-6 space-y-4">
              {data.bookings.length === 0 ? (
                <p className="text-sm text-mist">No hay reservas registradas todavía.</p>
              ) : (
                data.bookings.map((b) => (
                  <article
                    key={b.id}
                    className="flex flex-col justify-between gap-4 border hairline-subtle bg-surface p-5 md:flex-row md:items-center"
                  >
                    <div className="space-y-1 text-sm">
                      <p className="font-semibold text-ivory">
                        {b.slotDateAr} · {b.expectedItemName}{" "}
                        <span className="ml-2 border hairline-gold px-2 py-0.5 text-xs uppercase text-gold">
                          {b.status}
                        </span>
                        {b.paymentSource && (
                          <span className="ml-2 border hairline-subtle px-2 py-0.5 text-[11px] text-mist">
                            {b.paymentSource === "manual_admin" ? "Pago manual (Juli)" : "Webhook Throne"}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-mist">
                        ID: {b.id} · Esperado: {(b.expectedAmountMinor / 100).toFixed(2)}{" "}
                        {b.expectedCurrency}
                        {b.throneGifterUsername ? ` · Gifter: ${b.throneGifterUsername}` : ""}
                      </p>
                      {b.manualReviewReason && (
                        <p className="text-xs text-crimson-bright">
                          Revisión manual: {b.manualReviewReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(b.status === "manual_review" || b.status === "held") && (
                        <button
                          type="button"
                          onClick={() => handleBookingAction(b.id, "approve")}
                          className="min-h-[40px] bg-crimson px-3.5 text-xs font-semibold text-white"
                        >
                          Aprobar
                        </button>
                      )}
                      {b.status !== "cancelled" && b.status !== "completed" && (
                        <button
                          type="button"
                          onClick={() => handleBookingAction(b.id, "reject")}
                          className="min-h-[40px] border hairline-subtle px-3.5 text-xs text-mist hover:text-ivory"
                        >
                          Rechazar
                        </button>
                      )}
                      {b.status === "confirmed" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, "complete")}
                            className="min-h-[40px] border hairline-gold px-3.5 text-xs text-gold"
                          >
                            Completada
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookingAction(b.id, "no_show")}
                            className="min-h-[40px] border hairline-subtle px-3.5 text-xs text-mist"
                          >
                            No-show
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          {tab === "clients" && (
            <AdminManualClients
              sessionTypes={data.sessionTypes}
              clients={data.clients ?? []}
              manualPayments={data.manualPayments ?? []}
              auditLog={data.auditLog ?? []}
              onFeedback={setFeedback}
              onRefresh={loadOverview}
            />
          )}

          {tab === "sessions" && (
            <AdminScheduleTabs
              tab="sessions"
              sessionTypes={data.sessionTypes}
              templates={data.templates}
              exceptions={data.exceptions}
              onFeedback={setFeedback}
              onRefresh={loadOverview}
            />
          )}

          {tab === "access" && <AdminAccessPanel onFeedback={setFeedback} />}
        </>
      ) : null}
    </main>
  );
}
