"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID || "";

export function AdminInviteClaim() {
  const [token, setToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  const [label, setLabel] = useState("");
  const [googleClientId, setGoogleClientId] = useState(GOOGLE_CLIENT_ID);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [canClaimPassword, setCanClaimPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token") || "";
    const vt = params.get("verify_token") || "";
    setToken(t);
    setVerifyToken(vt);

    if (vt) {
      fetch("/api/admin-auth/verify-email", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: vt }),
      })
        .then((r) => r.json())
        .then((json: { ok?: boolean; email?: string; error?: string }) => {
          if (json.ok) {
            setMessage(`Correo verificado (${json.email}). Ya podés entrar al panel.`);
          } else {
            setError(json.error || "No se pudo verificar el correo.");
          }
        })
        .catch(() => setError("Error de red al verificar tu correo."))
        .finally(() => setLoading(false));
      return;
    }

    if (!t) {
      setError("Esta página requiere una invitación válida de un solo uso.");
      setLoading(false);
      return;
    }

    fetch(`/api/admin-auth/invitation?token=${encodeURIComponent(t)}`)
      .then((r) => r.json())
      .then(
        (json: {
          valid?: boolean;
          label?: string;
          googleEnabled?: boolean;
          googleClientId?: string | null;
          canClaimPassword?: boolean;
        }) => {
          const resolvedClientId = json.googleClientId || GOOGLE_CLIENT_ID;
          setValid(Boolean(json.valid));
          setLabel(json.label || "");
          setGoogleClientId(resolvedClientId);
          setGoogleEnabled(Boolean(json.googleEnabled && resolvedClientId));
          setCanClaimPassword(Boolean(json.canClaimPassword));
          if (!json.valid) {
            setError("Esta invitación no es válida, caducó o ya fue utilizada.");
          }
        }
      )
      .catch(() => setError("No se pudo verificar la invitación."))
      .finally(() => setLoading(false));
  }, []);

  const claimWithGoogle = async (idToken: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-auth/claim", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "google", token, idToken }),
      });
      const json = (await res.json()) as { ok?: boolean; email?: string; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo reclamar la invitación con Google.");
        return;
      }
      setValid(false);
      setMessage(`Acceso activado para ${json.email}. Ya podés entrar al panel.`);
    } catch {
      setError("Error de red al activar la cuenta.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!valid || !googleEnabled || !googleClientId) return;
    const mountGoogle = () => {
      const el = document.getElementById("google-admin-btn");
      if (!el || !window.google?.accounts?.id) return;
      el.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          if (resp.credential) void claimWithGoogle(resp.credential);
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
    } else {
      mountGoogle();
    }
  }, [valid, googleEnabled, googleClientId]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin-auth/claim", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "password",
          token,
          email,
          password,
          displayName,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        email?: string;
        emailVerified?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo completar el registro.");
        return;
      }
      setValid(false);
      setMessage(
        json.emailVerified
          ? `Acceso activado para ${json.email}. Ya podés entrar al panel.`
          : `Invitación reclamada para ${json.email}. Revisá tu correo para verificar la cuenta antes de entrar.`
      );
    } catch {
      setError("Error de red al enviar el registro.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-5 py-16 text-ivory">
      <Link
        href="/"
        className="inline-flex min-h-[40px] items-center text-xs uppercase tracking-[0.16em] text-gold hover:underline"
      >
        ← Volver a Goddess Juli
      </Link>

      <div className="mt-4 flex items-center gap-2 text-gold">
        <ShieldCheck className="h-5 w-5" />
        <span className="text-xs uppercase tracking-[0.16em]">Acceso privado</span>
      </div>
      <h1 className="mt-4 font-display text-3xl font-medium sm:text-4xl">
        Activar acceso de administradora
      </h1>
      <p className="mt-2 text-sm text-mist">
        Este enlace es de un solo uso y caduca automáticamente. Sin invitación válida no existe
        registro de administradora.
      </p>

      {loading && <p className="mt-8 text-sm text-mist">Verificando invitación...</p>}

      {message && (
        <div role="status" className="mt-6 space-y-4 border hairline-gold bg-surface p-5 text-sm">
          <p>{message}</p>
          <Link
            href="/admin/"
            className="inline-flex min-h-[42px] items-center bg-crimson px-5 text-xs font-semibold uppercase tracking-[0.12em] text-white"
          >
            Ir al panel /admin/
          </Link>
        </div>
      )}

      {error && !message && (
        <div role="alert" className="mt-6 border-l-2 border-crimson-bright bg-crimson/15 p-4 text-sm">
          {error}
        </div>
      )}

      {!loading && !verifyToken && valid && (
        <div className="mt-8 space-y-6 border hairline-gold bg-surface p-6">
          {label && <p className="text-xs uppercase tracking-[0.12em] text-gold">{label}</p>}

          {googleEnabled && (
            <div className="space-y-3 border-b hairline-subtle pb-6">
              <p className="text-xs text-mist">Opción recomendada (un toque):</p>
              <div className="w-full overflow-hidden bg-[#131314]">
                <div
                  id="google-admin-btn"
                  className="min-h-[44px] w-full max-w-full overflow-hidden"
                  style={{ colorScheme: "dark" }}
                />
              </div>
            </div>
          )}

          {canClaimPassword ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <p className="text-xs text-mist">
                {googleEnabled
                  ? "O creá tu acceso con correo y contraseña:"
                  : "Creá tu acceso con correo y contraseña:"}
              </p>
              <label className="block text-xs text-mist">
                Nombre (opcional)
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Correo electrónico *
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Contraseña (mínimo 10 caracteres) *
                <input
                  required
                  minLength={10}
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
                Activar con correo y contraseña
              </button>
            </form>
          ) : !googleEnabled ? (
            <p className="text-xs leading-relaxed text-mist">
              No hay ningún método de verificación activo para completar el alta por invitación.
              Avisá al propietario para habilitar Google.
            </p>
          ) : null}
        </div>
      )}
    </main>
  );
}
