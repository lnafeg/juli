"use client";

import React, { useEffect, useRef, useState } from "react";
import { KeyRound, LogIn, ShieldAlert } from "lucide-react";
import { TurnstileWidget } from "./TurnstileWidget";

interface AdminLoginGateProps {
  authError: string;
  onAuthenticated: () => Promise<void>;
}

const FALLBACK_GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID || "";

export function AdminLoginGate({ authError, onAuthenticated }: AdminLoginGateProps) {
  const [panelMode, setPanelMode] = useState<"login" | "code">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const turnstileRef = useRef<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string>(FALLBACK_GOOGLE_CLIENT_ID);
  const [googleReady, setGoogleReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    turnstileRef.current = turnstileToken;
  }, [turnstileToken]);

  useEffect(() => {
    fetch("/api/admin-auth/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { googleEnabled?: boolean; googleClientId?: string | null } | null) => {
        if (json?.googleEnabled && json.googleClientId) {
          setGoogleClientId(json.googleClientId);
        }
      })
      .catch(() => {
        // Keep build-time fallback if config endpoint is unavailable
      });
  }, []);

  const handleGoogleLogin = async (idToken: string) => {
    const token = turnstileRef.current;
    if (!token) {
      setError("Completá primero la verificación de seguridad de arriba antes de entrar con Google.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "google", idToken, turnstileToken: token }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; code?: string };
      if (!res.ok || !json.ok) {
        setTurnstileResetKey((k) => k + 1);
        const detail = json.code ? ` (${json.code})` : "";
        setError(`${json.error || "No se pudo iniciar sesión con Google."}${detail}`);
        return;
      }
      await onAuthenticated();
    } catch {
      setTurnstileResetKey((k) => k + 1);
      setError("Error de red al iniciar sesión con Google.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (panelMode !== "login" || !googleClientId) return;

    const mountGoogle = () => {
      const el = document.getElementById("google-admin-login-btn");
      if (!el || !window.google?.accounts?.id) return;
      el.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          if (resp.credential) void handleGoogleLogin(resp.credential);
        },
      });
      const availableWidth = Math.floor(el.parentElement?.getBoundingClientRect().width || el.clientWidth || 280);
      const btnWidth = Math.max(200, Math.min(360, availableWidth - 2));
      window.google.accounts.id.renderButton(el, {
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        logo_alignment: "left",
        text: "continue_with",
        width: btnWidth,
      });
      setGoogleReady(true);
    };

    const existing = document.querySelector('script[data-google-gsi="1"]');
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleGsi = "1";
      script.onload = mountGoogle;
      document.head.appendChild(script);
    } else if (window.google?.accounts?.id) {
      mountGoogle();
    }
  }, [panelMode, googleClientId]);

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
      const json = (await res.json()) as { ok?: boolean; error?: string; code?: string };
      if (!res.ok || !json.ok) {
        setTurnstileResetKey((k) => k + 1);
        const detail = json.code ? ` (${json.code})` : "";
        setError(`${json.error || "No se pudo iniciar sesión."}${detail}`);
        return;
      }
      await onAuthenticated();
    } catch {
      setTurnstileResetKey((k) => k + 1);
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
      const json = (await res.json()) as { ok?: boolean; error?: string; code?: string };
      if (!res.ok || !json.ok) {
        setTurnstileResetKey((k) => k + 1);
        const detail = json.code ? ` (${json.code})` : "";
        setError(`${json.error || "Código inválido, caducado o ya utilizado."}${detail}`);
        return;
      }
      window.location.href = `/admin/invitacion/?token=${encodeURIComponent(code.trim())}`;
    } catch {
      setTurnstileResetKey((k) => k + 1);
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

      <div className="flex flex-wrap gap-2">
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
          Tengo un código de invitación
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-[#f87171]/70 bg-[#7f1d1d]/30 p-3.5 text-sm font-medium text-[#fecaca]"
        >
          {error}
        </div>
      )}

      {panelMode === "login" ? (
        <div className="space-y-5 overflow-hidden border hairline-gold bg-surface p-4 sm:p-6">
          <h2 className="font-display text-2xl text-ivory">Iniciar sesión de administradora</h2>

          <TurnstileWidget
            key="admin-login-ts"
            onToken={setTurnstileToken}
            resetKey={turnstileResetKey}
          />

          {googleClientId && (
            <div className="space-y-2.5 border-b hairline-subtle pb-5">
              <p className="text-xs font-medium text-gold">Opción recomendada (un toque):</p>
              <div className="w-full overflow-hidden bg-[#131314]">
                <div
                  id="google-admin-login-btn"
                  className="flex min-h-[44px] w-full max-w-full justify-start overflow-hidden"
                  style={{ colorScheme: "dark" }}
                />
              </div>
              {!googleReady && (
                <p className="text-xs text-mist">Cargando botón de Google...</p>
              )}
              {!turnstileToken && (
                <p className="text-xs text-[#fcd34d]">
                  Primero completá la verificación de seguridad de arriba para entrar con Google.
                </p>
              )}
              {error && (
                <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                  {error}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            {googleClientId && (
              <p className="text-xs text-mist">O entrá con correo y contraseña:</p>
            )}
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
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              Entrar al panel
            </button>
          </form>
        </div>
      ) : (
        <form onSubmit={handleValidateCode} className="space-y-4 border hairline-gold bg-surface p-6">
          <h2 className="font-display text-2xl text-ivory">Activar con código de invitación</h2>
          <p className="text-xs leading-relaxed text-mist">
            Pegá el código de invitación de un solo uso que te enviaron para activar tu cuenta de
            administradora con Google o correo y contraseña.
          </p>
          <label className="block text-xs text-mist">
            Código de invitación
            <input
              required
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 font-mono text-sm tracking-wider text-ivory"
            />
          </label>
          <TurnstileWidget
            key="admin-code-ts"
            onToken={setTurnstileToken}
            resetKey={turnstileResetKey}
          />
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
