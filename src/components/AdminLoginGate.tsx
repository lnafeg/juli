"use client";

import React, { useState } from "react";
import { KeyRound, LogIn, ShieldAlert } from "lucide-react";
import { TurnstileWidget } from "./TurnstileWidget";

interface AdminLoginGateProps {
  authError: string;
  onAuthenticated: () => Promise<void>;
}

export function AdminLoginGate({ authError, onAuthenticated }: AdminLoginGateProps) {
  const [panelMode, setPanelMode] = useState<"login" | "code">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "password", email, password, turnstileToken }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo iniciar sesión.");
        return;
      }
      await onAuthenticated();
    } catch {
      setError("Error de red al iniciar sesión.");
    } finally {
      setBusy(false);
    }
  };

  const handleValidateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-auth/validate-code", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), turnstileToken }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "Código inválido, caducado o ya utilizado.");
        return;
      }
      window.location.href = `/admin/invitacion/?token=${encodeURIComponent(code.trim())}`;
    } catch {
      setError("Error de red al validar el código.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto mt-8 max-w-lg space-y-5">
      <div className="flex items-start gap-3 border hairline-subtle bg-surface p-4 text-xs text-mist">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <p>{authError}</p>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setPanelMode("login");
            setError(null);
          }}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 border px-4 text-xs font-semibold uppercase tracking-[0.12em] ${
            panelMode === "login"
              ? "border-gold bg-elevated text-ivory"
              : "hairline-subtle text-mist hover:text-ivory"
          }`}
        >
          <LogIn className="h-3.5 w-3.5" />
          Entrar
        </button>
        <button
          type="button"
          onClick={() => {
            setPanelMode("code");
            setError(null);
          }}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 border px-4 text-xs font-semibold uppercase tracking-[0.12em] ${
            panelMode === "code"
              ? "border-gold bg-elevated text-ivory"
              : "hairline-subtle text-mist hover:text-ivory"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Acceso
        </button>
      </div>

      {error && (
        <div role="alert" className="border-l-2 border-crimson-bright bg-crimson/15 p-3 text-xs text-ivory">
          {error}
        </div>
      )}

      {panelMode === "login" ? (
        <form onSubmit={handleLogin} className="space-y-4 border hairline-gold bg-surface p-6">
          <h2 className="font-display text-2xl text-ivory">Iniciar sesión de administradora</h2>
          <label className="block text-xs text-mist">
            Correo
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <label className="block text-xs text-mist">
            Contraseña
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
          <TurnstileWidget key="admin-login-ts" onToken={setTurnstileToken} />
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            Entrar al panel
          </button>
        </form>
      ) : (
        <form onSubmit={handleValidateCode} className="space-y-4 border hairline-gold bg-surface p-6">
          <h2 className="font-display text-2xl text-ivory">Activar con código de acceso</h2>
          <p className="text-xs leading-relaxed text-mist">
            Pegá el código de invitación de un solo uso que te enviaron para activar tu cuenta de
            administradora con Google o correo y contraseña.
          </p>
          <label className="block text-xs text-mist">
            Código de acceso
            <input
              required
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 font-mono text-sm tracking-wider text-ivory"
            />
          </label>
          <TurnstileWidget onToken={setTurnstileToken} />
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
          >
            Continuar
          </button>
        </form>
      )}
    </section>
  );
}
