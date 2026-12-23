"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy } from "lucide-react";
import type { AdminAuditRow } from "./AdminManualClients";
import { formatActivityEntry } from "@/lib/admin-activity";
import { ADMIN_ROLE_LABELS } from "@/lib/admin-labels";

interface InvitationRow {
  id: string;
  label: string;
  expires_at: string;
  claimed_at: string | null;
  claimed_email: string | null;
  revoked_at: string | null;
  created_by_email: string;
  created_at: string;
}

interface AdminAccountRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  auth_method: string;
  email_verified_at: string | null;
  revoked_at: string | null;
  created_at: string;
  active_sessions: number;
}

interface AdminAccessPanelProps {
  currentAdminEmail?: string;
  auditLog: AdminAuditRow[];
  onFeedback: (msg: string) => void;
}

export function AdminAccessPanel({
  currentAdminEmail,
  auditLog,
  onFeedback,
}: AdminAccessPanelProps) {
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [loadedCurrentEmail, setLoadedCurrentEmail] = useState<string | undefined>(
    currentAdminEmail
  );
  const [label, setLabel] = useState("Invitación para Juli");
  const [generatedInvite, setGeneratedInvite] = useState<{
    inviteUrl: string;
    inviteCode: string;
  } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<{
    type: "invitation" | "account";
    id: string;
    label: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/invitations", { credentials: "include" });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        currentAdminEmail?: string;
        invitations?: InvitationRow[];
        accounts?: AdminAccountRow[];
      };
      if (!res.ok || !json.ok) {
        setError(
          json.error ||
            "Solo la cuenta propietaria puede invitar o revocar accesos del equipo."
        );
        return;
      }
      setError(null);
      if (json.currentAdminEmail) setLoadedCurrentEmail(json.currentAdminEmail);
      setInvitations(json.invitations ?? []);
      setAccounts(json.accounts ?? []);
    } catch {
      setError("No se pudieron cargar las cuentas e invitaciones.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        inviteUrl?: string;
        inviteCode?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.inviteUrl || !json.inviteCode) {
        onFeedback(json.error || "No se pudo generar la invitación.");
        return;
      }
      setGeneratedInvite({ inviteUrl: json.inviteUrl, inviteCode: json.inviteCode });
      onFeedback("Invitación de un solo uso creada (72 h). Copiá el enlace o el código ahora.");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!confirmRevoke) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/invitations/revoke", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: confirmRevoke.type,
          targetId: confirmRevoke.id,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo revocar.");
        return;
      }
      onFeedback(
        confirmRevoke.type === "account"
          ? "Acceso revocado y sesiones cerradas."
          : "Invitación anulada."
      );
      setConfirmRevoke(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const activeEmail = (loadedCurrentEmail || currentAdminEmail || "").toLowerCase();
  const activities = auditLog.map(formatActivityEntry);

  return (
    <div className="mt-8 space-y-10">
      {error ? (
        <p className="border-l-2 border-gold bg-surface/60 px-5 py-4 text-sm text-mist">
          {error}
        </p>
      ) : (
        <>
          <form onSubmit={handleGenerate} className="space-y-4 border-t hairline-gold pt-5">
            <h2 className="font-display text-3xl text-ivory">
              Invitar a otra persona al equipo
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-mist">
              El enlace principal y el código de respaldo son la misma invitación de un solo uso y
              vencen a las 72 horas. Compartilos únicamente con quien deba administrar el panel. Al
              usarse por cualquiera de las dos vías, la otra queda anulada.
            </p>

            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[240px] flex-1 text-xs text-mist">
                Nombre o referencia
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] bg-crimson px-6 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:opacity-60"
              >
                Generar invitación (72 h)
              </button>
            </div>

            {generatedInvite && (
              <div className="space-y-4 border-l-2 border-gold bg-surface/70 px-5 py-4">
                <p className="text-sm font-medium text-gold">
                  Compartilo ahora: no se volverá a mostrar por seguridad.
                </p>

                <div className="space-y-1.5">
                  <p className="text-xs text-mist">Enlace directo (recomendado)</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <code className="max-w-full flex-1 break-all text-xs text-ivory">
                      {generatedInvite.inviteUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(generatedInvite.inviteUrl);
                        onFeedback("Enlace de invitación copiado.");
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 border hairline-gold px-4 text-xs text-gold hover:bg-elevated"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copiar enlace
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t hairline-subtle pt-3">
                  <p className="text-xs text-mist">Código de respaldo</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <code className="flex-1 font-mono text-sm tracking-wider text-ivory">
                      {generatedInvite.inviteCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(generatedInvite.inviteCode);
                        onFeedback("Código de respaldo copiado.");
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 border hairline-subtle px-4 text-xs text-ivory hover:border-gold hover:text-gold"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copiar código
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>

          {/* Confirmación inline antes de revocar */}
          {confirmRevoke && (
            <div
              role="alertdialog"
              aria-labelledby="revoke-confirm-title"
              className="space-y-3 border-l-2 border-[#f87171] bg-[#7f1d1d]/20 px-5 py-4"
            >
              <p id="revoke-confirm-title" className="text-sm font-medium text-[#fca5a5]">
                ¿Confirmás revocar «{confirmRevoke.label}»?
              </p>
              <p className="text-sm text-ivory/90">
                {confirmRevoke.type === "account"
                  ? "La persona perderá acceso al instante y se cerrarán sus sesiones abiertas. Para volver a entrar necesitará una invitación nueva."
                  : "El enlace y su código de respaldo dejarán de funcionar de inmediato."}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmRevoke}
                  className="min-h-[44px] border border-[#f87171] bg-[#991b1b] px-5 text-sm font-medium text-white hover:bg-[#b91c1c] disabled:opacity-60"
                >
                  Sí, revocar ahora
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(null)}
                  className="min-h-[44px] border hairline-subtle px-5 text-sm text-ivory hover:border-gold"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Cuentas */}
          <section className="border-t hairline-gold pt-5">
            <h3 className="font-display text-3xl text-ivory">Cuentas del equipo</h3>
            {accounts.length === 0 ? (
              <p className="mt-3 text-sm text-mist">
                Todavía no hay cuentas registradas.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-white/10">
                {accounts.map((a) => {
                  const isOwner = a.role === "owner";
                  const isSelf = activeEmail !== "" && a.email.toLowerCase() === activeEmail;
                  const canRevoke = !a.revoked_at && !isOwner && !isSelf;

                  return (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-4 text-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ivory">{a.email}</span>
                          {isOwner && (
                            <span className="border border-gold px-2 py-0.5 text-xs text-gold">
                              Cuenta propietaria
                            </span>
                          )}
                          {isSelf && (
                            <span className="border hairline-subtle px-2 py-0.5 text-xs text-ivory">
                              Tu cuenta actual
                            </span>
                          )}
                          {a.revoked_at && (
                            <span className="border border-[#f87171]/60 px-2 py-0.5 text-xs text-[#fca5a5]">
                              Revocada
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-mist">
                          {ADMIN_ROLE_LABELS[a.role] || ADMIN_ROLE_LABELS.admin}
                        </p>
                        <p className="text-xs text-mist">
                          Acceso con {a.auth_method === "google" ? "Google" : "correo y contraseña"} ·{" "}
                          {a.email_verified_at ? "Correo verificado" : "Pendiente de verificación"} ·{" "}
                          {a.active_sessions === 0
                            ? "Sin sesiones activas"
                            : a.active_sessions === 1
                              ? "1 sesión activa"
                              : `${a.active_sessions} sesiones activas`}
                        </p>
                      </div>

                      {canRevoke ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setConfirmRevoke({
                              type: "account",
                              id: a.id,
                              label: a.email,
                            })
                          }
                          className="min-h-[44px] border border-[#f87171]/70 px-4 text-xs font-medium text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                        >
                          Revocar acceso
                        </button>
                      ) : !a.revoked_at ? (
                        <span className="py-2 text-xs text-mist">Protegida</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Invitaciones */}
          <section className="border-t hairline-subtle pt-5">
            <h3 className="font-display text-2xl text-ivory">Invitaciones enviadas</h3>
            {invitations.length === 0 ? (
              <p className="mt-3 text-sm text-mist">No generaste invitaciones todavía.</p>
            ) : (
              <ul className="mt-4 divide-y divide-white/10 text-sm">
                {invitations.map((inv) => {
                  const expired = inv.expires_at <= new Date().toISOString();
                  const status = inv.revoked_at
                    ? "Anulada"
                    : inv.claimed_at
                      ? `Aceptada${inv.claimed_email ? ` (${inv.claimed_email})` : ""}`
                      : expired
                        ? "Vencida"
                        : "Pendiente";
                  return (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-ivory">
                          {inv.label} — <span className="text-gold">{status}</span>
                        </p>
                        <p className="text-xs text-mist">
                          Vence: {new Date(inv.expires_at).toLocaleString("es-AR")}
                        </p>
                      </div>
                      {!inv.claimed_at && !inv.revoked_at && !expired && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setConfirmRevoke({
                              type: "invitation",
                              id: inv.id,
                              label: inv.label,
                            })
                          }
                          className="min-h-[44px] border hairline-subtle px-4 text-xs text-mist hover:border-[#f87171] hover:text-[#fca5a5]"
                        >
                          Anular invitación
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {/* Actividad reciente en frases humanas, sin IDs ni eventos internos */}
      <section className="border-t hairline-gold pt-5">
        <h3 className="font-display text-3xl text-ivory">Actividad reciente</h3>
        <p className="mt-1 text-sm text-mist">
          Últimos cambios realizados en el panel, en lenguaje claro.
        </p>
        {activities.length === 0 ? (
          <p className="mt-4 text-sm text-mist">Todavía no hay movimientos registrados.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/10 text-sm">
            {activities.map((item) => (
              <li key={item.id} className="py-3">
                <p className="text-ivory">{item.summary}</p>
                <p className="mt-0.5 text-xs text-mist">
                  {item.actor} · {item.timestampLabel}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
