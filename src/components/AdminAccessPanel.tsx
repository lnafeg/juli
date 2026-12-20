"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, ShieldBan } from "lucide-react";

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
  onFeedback: (msg: string) => void;
}

export function AdminAccessPanel({ onFeedback }: AdminAccessPanelProps) {
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [label, setLabel] = useState("Invitación para Juli");
  const [generatedInvite, setGeneratedInvite] = useState<{
    inviteUrl: string;
    inviteCode: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/invitations", { credentials: "include" });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        invitations?: InvitationRow[];
        accounts?: AdminAccountRow[];
      };
      if (!res.ok || !json.ok) {
        setError(json.error || "Solo el propietario puede gestionar accesos de administradora.");
        return;
      }
      setError(null);
      setInvitations(json.invitations ?? []);
      setAccounts(json.accounts ?? []);
    } catch {
      setError("Error de red al cargar invitaciones.");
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

  const handleRevoke = async (targetType: "invitation" | "account", targetId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/invitations/revoke", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo revocar.");
        return;
      }
      onFeedback(
        targetType === "account"
          ? "Cuenta revocada y sesiones invalidadas."
          : "Invitación revocada."
      );
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="mt-6 border hairline-subtle bg-surface p-6 text-sm text-mist">
        {error}
      </div>
    );
  }

  return (
    <section className="mt-6 space-y-6">
      <form onSubmit={handleGenerate} className="space-y-4 border hairline-gold bg-surface p-6">
        <div className="flex items-center gap-2 text-ivory">
          <KeyRound className="h-4 w-4 text-gold" />
          <h2 className="font-display text-2xl">Invitación de administradora (un solo uso)</h2>
        </div>
        <p className="text-xs leading-relaxed text-mist">
          El enlace principal y el código de respaldo son el mismo secreto de un solo uso y caducan
          a las 72 horas. Compartilos únicamente con quien deba ser administradora; al reclamarse
          por cualquiera de las dos vías, la otra queda anulada automáticamente.
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[220px] text-xs text-mist">
            Etiqueta interna
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            Generar invitación (72 h)
          </button>
        </div>

        {generatedInvite && (
          <div className="space-y-4 border hairline-gold bg-void p-4">
            <p className="text-xs font-semibold text-gold">
              Compartilo solo con quien deba ser administradora (no se volverá a mostrar):
            </p>

            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-mist">
                Enlace principal (recomendado — 2 toques)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 break-all text-xs text-ivory">
                  {generatedInvite.inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(generatedInvite.inviteUrl);
                    onFeedback("Enlace de invitación copiado al portapapeles.");
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 border hairline-gold px-3 text-xs text-gold"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar enlace
                </button>
              </div>
            </div>

            <div className="space-y-1.5 border-t hairline-subtle pt-3">
              <p className="text-[11px] uppercase tracking-[0.12em] text-mist">
                Código de respaldo (para pegar en /admin → Acceso)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 font-mono text-sm tracking-wider text-ivory">
                  {generatedInvite.inviteCode}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(generatedInvite.inviteCode);
                    onFeedback("Código de respaldo copiado al portapapeles.");
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 border hairline-subtle px-3 text-xs text-ivory hover:border-gold hover:text-gold"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar código
                </button>
              </div>
            </div>
          </div>
        )}
      </form>

      <div className="border hairline-subtle bg-surface p-6">
        <h3 className="font-display text-xl text-ivory">Cuentas de administradora</h3>
        {accounts.length === 0 ? (
          <p className="mt-3 text-sm text-mist">Todavía nadie reclamó una cuenta de administradora.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {accounts.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 border hairline-subtle bg-void p-4 text-xs"
              >
                <div className="space-y-1">
                  <p className="text-sm font-medium text-ivory">{a.email}</p>
                  <p className="text-mist">
                    Método: {a.auth_method === "google" ? "Google" : "Correo + contraseña"} ·{" "}
                    {a.email_verified_at ? "Verificado" : "Pendiente verificación"} · Sesiones
                    activas: {a.active_sessions}
                  </p>
                  <p className="text-mist">
                    Alta: {new Date(a.created_at).toLocaleString("es-AR")}
                    {a.revoked_at ? ` · Revocada: ${new Date(a.revoked_at).toLocaleString("es-AR")}` : ""}
                  </p>
                </div>
                {!a.revoked_at && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRevoke("account", a.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 border border-crimson-bright px-3 text-xs text-crimson-bright hover:bg-crimson/15"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    Revocar acceso
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border hairline-subtle bg-surface p-6">
        <h3 className="font-display text-xl text-ivory">Historial de invitaciones</h3>
        {invitations.length === 0 ? (
          <p className="mt-3 text-sm text-mist">No hay invitaciones generadas todavía.</p>
        ) : (
          <div className="mt-4 space-y-2 text-xs">
            {invitations.map((inv) => {
              const expired = inv.expires_at <= new Date().toISOString();
              const status = inv.revoked_at
                ? "Revocada"
                : inv.claimed_at
                  ? `Reclamada (${inv.claimed_email || "ok"})`
                  : expired
                    ? "Caducada"
                    : "Activa";
              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 border hairline-subtle bg-void p-3"
                >
                  <div>
                    <p className="text-ivory">
                      {inv.label} — <span className="text-gold">{status}</span>
                    </p>
                    <p className="text-mist">
                      Expira: {new Date(inv.expires_at).toLocaleString("es-AR")} · Creada por{" "}
                      {inv.created_by_email}
                    </p>
                  </div>
                  {!inv.claimed_at && !inv.revoked_at && !expired && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRevoke("invitation", inv.id)}
                      className="min-h-[36px] border hairline-subtle px-3 text-mist hover:text-ivory"
                    >
                      Revocar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
