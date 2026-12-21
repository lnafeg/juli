"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { UserProfileDTO } from "@/server/types";
import { AccountAuthForms } from "./AccountAuthForms";
import {
  AccountProfileEditor,
  type LinkedBookingDTO,
  type ManualPaymentDTO,
} from "./AccountProfileEditor";

function bytesToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToUint8(val: string): Uint8Array {
  const norm = val.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm + "=".repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function AccountPortal() {
  const [authTab, setAuthTab] = useState<"login" | "register" | "post_payment">("login");
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfileDTO | null>(null);
  const [bookings, setBookings] = useState<LinkedBookingDTO[]>([]);
  const [manualPayments, setManualPayments] = useState<ManualPaymentDTO[]>([]);

  const [bookingId, setBookingId] = useState("");
  const [statusToken, setStatusToken] = useState("");
  const [hasBookingParams, setHasBookingParams] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [telegramHandle, setTelegramHandle] = useState("");
  const [timezone, setTimezone] = useState("America/Argentina/Buenos_Aires");
  const [limitsNotes, setLimitsNotes] = useState("");

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/me", { credentials: "include" });
      if (res.ok) {
        const json = (await res.json()) as {
          profile: UserProfileDTO;
          bookings: LinkedBookingDTO[];
          manualPayments?: ManualPaymentDTO[];
        };
        setProfile(json.profile);
        setBookings(json.bookings || []);
        setManualPayments(json.manualPayments || []);
        setAlias(json.profile.alias);
        setEmail(json.profile.email || "");
        setTelegramHandle(json.profile.telegramHandle || "");
        setTimezone(json.profile.timezone || "America/Argentina/Buenos_Aires");
        setLimitsNotes(json.profile.limitsNotes || "");
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detectedTz) setTimezone(detectedTz);
    } catch {
      // Keep default
    }

    fetch("/api/account/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { emailEnabled?: boolean } | null) => {
        setEmailEnabled(Boolean(json?.emailEnabled));
      })
      .catch(() => {
        setEmailEnabled(false);
      });

    const params = new URLSearchParams(window.location.search);
    const qBookingId = params.get("bookingId");
    const qToken = params.get("token");
    const qMagic = params.get("magic_token");
    const qClaim = params.get("claim_token");

    if (qBookingId || qToken) {
      if (qBookingId) setBookingId(qBookingId);
      if (qToken) setStatusToken(qToken);
      if (qBookingId && qToken) setHasBookingParams(true);
      setAuthTab("post_payment");
    }

    if (qClaim) {
      fetch(`/api/account/claim?token=${encodeURIComponent(qClaim)}`, { credentials: "include" })
        .then(async (res) => {
          const json = (await res.json()) as { ok?: boolean; error?: string };
          if (!res.ok || !json.ok) {
            setError(json.error || "El enlace de reclamación expiró o ya fue usado.");
          } else {
            setMessage("Cuenta activada correctamente. Podés completar tu email o activar acceso rápido.");
            window.history.replaceState({}, "", "/mi-acceso/");
          }
        })
        .catch(() => setError("Error al validar el enlace de reclamación."))
        .finally(() => loadSession());
    } else if (qMagic) {
      fetch(`/api/account/magic-link?token=${encodeURIComponent(qMagic)}`, {
        credentials: "include",
      })
        .then(async (res) => {
          const json = (await res.json()) as { ok?: boolean; error?: string };
          if (!res.ok || !json.ok) {
            setError(json.error || "El enlace de acceso expiró o ya fue usado.");
          } else {
            setMessage("Acceso verificado correctamente.");
            window.history.replaceState({}, "", "/mi-acceso/");
          }
        })
        .catch(() => setError("Error al validar el enlace de acceso."))
        .finally(() => loadSession());
    } else {
      loadSession();
    }
  }, [loadSession]);

  const handleLoginMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, turnstileToken }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !json.ok) setError(json.error || "No se pudo enviar el enlace.");
      else setMessage(json.message || "Revisá tu correo para iniciar sesión.");
    } catch {
      setError("Error de red al solicitar acceso.");
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    if (!window.PublicKeyCredential) {
      setError("Tu navegador no soporta acceso con huella / Face ID.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const optRes = await fetch("/api/account/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login-options" }),
      });
      const opts = (await optRes.json()) as { ok?: boolean; challenge?: string; rpId?: string };
      if (!optRes.ok || !opts.ok || !opts.challenge) {
        setError("No se pudo iniciar sesión con huella / Face ID.");
        return;
      }

      const cred = (await navigator.credentials.get({
        publicKey: {
          challenge: base64UrlToUint8(opts.challenge) as unknown as BufferSource,
          rpId: opts.rpId,
          userVerification: "preferred",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) {
        setError("Acceso con huella / Face ID cancelado.");
        return;
      }

      const resp = cred.response as AuthenticatorAssertionResponse;
      const verRes = await fetch("/api/account/passkey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login-verify",
          challenge: opts.challenge,
          credentialId: cred.id,
          clientDataJSON: bytesToBase64Url(resp.clientDataJSON),
          authenticatorData: bytesToBase64Url(resp.authenticatorData),
          signature: bytesToBase64Url(resp.signature),
        }),
      });
      const verified = (await verRes.json()) as { ok?: boolean; error?: string };
      if (!verRes.ok || !verified.ok) {
        setError(verified.error || "No se reconoció este dispositivo.");
        return;
      }
      setMessage("Sesión iniciada correctamente.");
      await loadSession();
    } catch {
      setError("No se pudo autenticar con huella / Face ID en este dispositivo.");
    } finally {
      setBusy(false);
    }
  };

  const handlePreRegisterMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alias,
          email,
          telegramHandle,
          timezone,
          limitsNotes,
          turnstileToken,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !json.ok) setError(json.error || "No se pudo crear la cuenta.");
      else setMessage(json.message || "Revisá tu correo: te enviamos un enlace para confirmar tu cuenta.");
    } catch {
      setError("Error de red al crear tu cuenta.");
    } finally {
      setBusy(false);
    }
  };

  const handlePostPaymentMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingId.trim() || !statusToken.trim()) {
      setError(
        "Usá el enlace directo que aparece después de confirmar tu pago, o desplegá «Tengo un código manual de reserva» para completarlo."
      );
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/account/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId,
          statusToken,
          email,
          alias,
          telegramHandle,
          timezone,
          limitsNotes,
          turnstileToken,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) setError(json.error || "No se pudo enviar el enlace de acceso.");
      else setMessage("Revisá tu correo: te enviamos un enlace de un solo uso (válido por 15 minutos).");
    } catch {
      setError("Error de red al solicitar el enlace de acceso.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterPasskey = async (mode: "pre" | "post") => {
    if (!window.PublicKeyCredential) {
      setError("Tu navegador no soporta acceso con huella / Face ID.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const optRes = await fetch("/api/account/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode === "pre" ? "pre-register-options" : "register-options",
          bookingId: mode === "post" ? bookingId : undefined,
          statusToken: mode === "post" ? statusToken : undefined,
          turnstileToken: mode === "pre" ? turnstileToken : undefined,
          alias,
          email: email || undefined,
          telegramHandle,
          timezone,
          limitsNotes,
        }),
      });
      const opts = (await optRes.json()) as {
        ok?: boolean;
        error?: string;
        challenge?: string;
        userHandle?: string;
        rpId?: string;
        rpName?: string;
      };
      if (!optRes.ok || !opts.ok || !opts.challenge || !opts.userHandle) {
        setError(opts.error || "No se pudo activar el acceso con huella / Face ID.");
        return;
      }

      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8(opts.challenge) as unknown as BufferSource,
          rp: { name: opts.rpName || "Goddess Juli", id: opts.rpId },
          user: {
            id: new TextEncoder().encode(opts.userHandle),
            name: alias || "sumiso",
            displayName: alias || "Sumiso",
          },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!credential) {
        setError("Activación cancelada.");
        return;
      }

      const resp = credential.response as AuthenticatorAttestationResponse;
      const spki = resp.getPublicKey?.();
      if (!spki) {
        setError("Tu navegador no admite huella / Face ID en este dispositivo.");
        return;
      }

      const imported = await crypto.subtle.importKey(
        "spki",
        spki,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["verify"]
      );
      const publicKeyJwk = await crypto.subtle.exportKey("jwk", imported);

      const verifyRes = await fetch("/api/account/passkey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register-verify",
          challenge: opts.challenge,
          credentialId: credential.id,
          publicKeyJwk,
          clientDataJSON: bytesToBase64Url(resp.clientDataJSON),
          transports: resp.getTransports?.() ?? [],
        }),
      });
      const verified = (await verifyRes.json()) as { ok?: boolean; error?: string };
      if (!verifyRes.ok || !verified.ok) {
        setError(verified.error || "No se pudo activar el acceso con huella / Face ID.");
        return;
      }
      setMessage("Acceso rápido activado correctamente.");
      await loadSession();
    } catch {
      setError("No se pudo activar huella / Face ID en este dispositivo.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/account/me", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alias, email, telegramHandle, timezone, limitsNotes }),
      });
      const json = (await res.json()) as { ok?: boolean; profile?: UserProfileDTO; error?: string };
      if (!res.ok || !json.ok || !json.profile) setError(json.error || "No se pudo guardar.");
      else {
        setProfile(json.profile);
        setMessage("Perfil actualizado.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/account/logout", { method: "POST", credentials: "include" });
    setProfile(null);
    setMessage("Sesión cerrada.");
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/account/me", { method: "DELETE", credentials: "include" });
      if (!res.ok) setError("No se pudo eliminar la cuenta.");
      else {
        setProfile(null);
        setBookings([]);
        setManualPayments([]);
        setMessage("Cuenta y datos personales eliminados definitivamente.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFieldChange = (
    field: "alias" | "email" | "telegramHandle" | "timezone" | "limitsNotes",
    value: string
  ) => {
    if (field === "alias") setAlias(value);
    else if (field === "email") setEmail(value);
    else if (field === "telegramHandle") setTelegramHandle(value);
    else if (field === "timezone") setTimezone(value);
    else setLimitsNotes(value);
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-14 text-ivory sm:px-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center text-xs uppercase tracking-[0.16em] text-gold hover:underline"
      >
        ← Volver a Goddess Juli
      </Link>

      <h1 className="mt-5 font-display text-4xl font-medium sm:text-5xl">
        Mi cuenta y acceso
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-mist">
        Podés reservar como invitado y activar tu cuenta después de pagar, o crearla antes de
        reservar de forma opcional. Tener cuenta no da acceso a Juli ni prioridad hasta pagar.
      </p>

      {message && (
        <div role="status" className="mt-6 border hairline-gold bg-surface px-4 py-3 text-sm text-ivory">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-6 border-l-2 border-crimson-bright bg-crimson/15 px-4 py-3 text-sm text-ivory">
          {error}
        </div>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-mist">Verificando sesión...</p>
      ) : profile ? (
        <AccountProfileEditor
          alias={alias}
          email={email}
          telegramHandle={telegramHandle}
          timezone={timezone}
          limitsNotes={limitsNotes}
          hasVerifiedPayment={profile.hasVerifiedPayment}
          bookings={bookings}
          manualPayments={manualPayments}
          busy={busy}
          onChangeField={handleFieldChange}
          onSave={handleSaveProfile}
          onLogout={handleLogout}
          onDelete={handleDeleteAccount}
        />
      ) : (
        <AccountAuthForms
          authTab={authTab}
          emailEnabled={emailEnabled}
          onChangeTab={(next) => {
            setAuthTab(next);
            setError(null);
          }}
          loginEmail={loginEmail}
          onChangeLoginEmail={setLoginEmail}
          bookingId={bookingId}
          onChangeBookingId={setBookingId}
          statusToken={statusToken}
          onChangeStatusToken={setStatusToken}
          hasBookingParams={hasBookingParams}
          alias={alias}
          email={email}
          telegramHandle={telegramHandle}
          timezone={timezone}
          limitsNotes={limitsNotes}
          onChangeField={handleFieldChange}
          onTurnstileToken={setTurnstileToken}
          busy={busy}
          onLoginMagic={handleLoginMagic}
          onPasskeyLogin={handlePasskeyLogin}
          onPreRegisterMagic={handlePreRegisterMagic}
          onPostPaymentMagic={handlePostPaymentMagic}
          onRegisterPasskey={handleRegisterPasskey}
        />
      )}
    </main>
  );
}
