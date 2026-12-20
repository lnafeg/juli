"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Mail } from "lucide-react";
import type { UserProfileDTO } from "@/server/types";
import { AccountProfileEditor, type LinkedBookingDTO } from "./AccountProfileEditor";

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
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfileDTO | null>(null);
  const [bookings, setBookings] = useState<LinkedBookingDTO[]>([]);
  const [bookingId, setBookingId] = useState("");
  const [statusToken, setStatusToken] = useState("");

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
        };
        setProfile(json.profile);
        setBookings(json.bookings || []);
        setAlias(json.profile.alias);
        setEmail(json.profile.email || "");
        setTelegramHandle(json.profile.telegramHandle || "");
        setTimezone(json.profile.timezone || "UTC");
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

    const params = new URLSearchParams(window.location.search);
    const qBookingId = params.get("bookingId");
    const qToken = params.get("token");
    const qMagic = params.get("magic_token");

    if (qBookingId) setBookingId(qBookingId);
    if (qToken) setStatusToken(qToken);

    if (qMagic) {
      fetch(`/api/account/magic-link?token=${encodeURIComponent(qMagic)}`, {
        credentials: "include",
      })
        .then(async (res) => {
          const json = (await res.json()) as { ok?: boolean; error?: string };
          if (!res.ok || !json.ok) {
            setError(json.error || "El enlace mágico expiró o ya fue usado.");
          } else {
            setMessage("Acceso verificado correctamente.");
            window.history.replaceState({}, "", "/mi-acceso/");
          }
        })
        .catch(() => setError("Error al validar el enlace mágico."))
        .finally(() => loadSession());
    } else {
      loadSession();
    }
  }, [loadSession]);

  const handleRequestMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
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
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "No se pudo enviar el enlace mágico.");
        return;
      }
      setMessage("Enviamos tu enlace mágico de un solo uso (válido por 15 minutos). Revisá tu correo.");
    } catch {
      setError("Error de red al solicitar el enlace mágico.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterPasskey = async () => {
    if (!window.PublicKeyCredential) {
      setError("Tu navegador no soporta passkeys (WebAuthn). Usá el enlace mágico por email.");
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
          action: "register-options",
          bookingId,
          statusToken,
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
        setError(opts.error || "No se pudo iniciar el registro con passkey.");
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
        setError("Registro de passkey cancelado.");
        return;
      }

      const resp = credential.response as AuthenticatorAttestationResponse;
      const spki = resp.getPublicKey?.();
      if (!spki) {
        setError("El navegador no expuso la clave pública SPKI. Usá enlace mágico por email.");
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
        setError(verified.error || "No se pudo completar el registro de passkey.");
        return;
      }

      setMessage("Passkey creada y vinculada a tu reserva confirmada.");
      await loadSession();
    } catch {
      setError("No se pudo crear la passkey en este dispositivo.");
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
      if (!res.ok || !json.ok || !json.profile) {
        setError(json.error || "No se pudo guardar el perfil.");
        return;
      }
      setProfile(json.profile);
      setMessage("Perfil actualizado.");
    } catch {
      setError("Error al actualizar tus datos.");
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
    setError(null);
    try {
      const res = await fetch("/api/account/me", { method: "DELETE", credentials: "include" });
      if (!res.ok) {
        setError("No se pudo eliminar la cuenta.");
        return;
      }
      setProfile(null);
      setBookings([]);
      setMessage("Tu cuenta, passkeys, sesiones y datos de perfil fueron eliminados definitivamente.");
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
        Acceso personal post-pago
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-mist">
        No se crean cuentas antes de pagar. Este acceso se habilita únicamente con una reserva
        confirmada en Throne — sin documentos ni datos de pago.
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
          bookings={bookings}
          busy={busy}
          onChangeField={handleFieldChange}
          onSave={handleSaveProfile}
          onLogout={handleLogout}
          onDelete={handleDeleteAccount}
        />
      ) : (
        <form onSubmit={handleRequestMagicLink} className="mt-8 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <h2 className="font-display text-2xl text-ivory">
            Activar acceso con reserva confirmada
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs text-mist">
              ID de reserva confirmada *
              <input
                required
                placeholder="bk_..."
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>

            <label className="block text-xs text-mist">
              Token de reserva *
              <input
                required
                type="password"
                value={statusToken}
                onChange={(e) => setStatusToken(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>

            <label className="block text-xs text-mist">
              Alias *
              <input
                required
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>

            <label className="block text-xs text-mist">
              Usuario de Telegram
              <input
                placeholder="@tuusuario"
                value={telegramHandle}
                onChange={(e) => setTelegramHandle(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>

            <label className="block text-xs text-mist">
              Email (requerido solo para enlace mágico; opcional con passkey)
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>

            <label className="block text-xs text-mist">
              Zona horaria
              <input
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>

          <label className="block text-xs text-mist">
            Notas de límites (opcional)
            <textarea
              rows={3}
              value={limitsNotes}
              onChange={(e) => setLimitsNotes(e.target.value)}
              className="mt-1.5 w-full border hairline-subtle bg-void p-3 text-sm text-ivory"
            />
          </label>

          <p className="border-l-2 border-gold/60 pl-3 text-xs leading-relaxed text-mist">
            Aviso sobre recuperación: si creás tu acceso solo con <strong className="text-ivory">Passkey</strong>{" "}
            sin indicar email y perdés ese dispositivo, no podremos recuperar la cuenta ni tu historial.
            Si querés opción de recuperación, agregá un email opcional.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              <span>Enviar enlace mágico por email</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleRegisterPasskey}
              className="inline-flex min-h-[48px] items-center gap-2 border hairline-gold bg-void px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold hover:bg-elevated disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              <span>Registrar con Passkey (sin email)</span>
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
