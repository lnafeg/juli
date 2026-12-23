"use client";

import React from "react";
import { CheckCircle2, Fingerprint, Info, LogIn, Mail } from "lucide-react";
import { TimezoneSelect } from "./TimezoneSelect";
import { TurnstileWidget } from "./TurnstileWidget";

interface AccountAuthFormsProps {
  authTab: "login" | "register" | "post_payment";
  onChangeTab: (tab: "login" | "register" | "post_payment") => void;
  emailEnabled: boolean;
  loginEmail: string;
  onChangeLoginEmail: (val: string) => void;
  bookingId: string;
  onChangeBookingId: (val: string) => void;
  statusToken: string;
  onChangeStatusToken: (val: string) => void;
  hasBookingParams?: boolean;
  alias: string;
  email: string;
  telegramHandle: string;
  timezone: string;
  limitsNotes: string;
  onChangeField: (
    field: "alias" | "email" | "telegramHandle" | "timezone" | "limitsNotes",
    value: string
  ) => void;
  onTurnstileToken: (token: string | null) => void;
  busy: boolean;
  onLoginMagic: (e: React.FormEvent) => void;
  onPasskeyLogin: () => void;
  onPreRegisterMagic: (e: React.FormEvent) => void;
  onPostPaymentMagic: (e: React.FormEvent) => void;
  onRegisterPasskey: (mode: "pre" | "post") => void;
}

export function AccountAuthForms({
  authTab,
  onChangeTab,
  emailEnabled,
  loginEmail,
  onChangeLoginEmail,
  bookingId,
  onChangeBookingId,
  statusToken,
  onChangeStatusToken,
  hasBookingParams = false,
  alias,
  email,
  telegramHandle,
  timezone,
  limitsNotes,
  onChangeField,
  onTurnstileToken,
  busy,
  onLoginMagic,
  onPasskeyLogin,
  onPreRegisterMagic,
  onPostPaymentMagic,
  onRegisterPasskey,
}: AccountAuthFormsProps) {
  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2 border-b hairline-subtle pb-4">
        {(
          [
            ["login", "Ya tengo cuenta"],
            ["register", "Crear cuenta (opcional)"],
            ["post_payment", "Activar reserva pagada"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onChangeTab(key)}
            className={`min-h-[42px] border px-4 text-xs font-semibold uppercase tracking-[0.12em] ${
              authTab === key
                ? "border-gold bg-elevated text-ivory"
                : "hairline-subtle text-mist hover:text-ivory"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!emailEnabled && (
        <div className="mt-5 flex items-start gap-2.5 border hairline-gold/50 bg-void/90 px-4 py-3 text-xs leading-relaxed text-mist">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
          <p>
            El acceso por correo electrónico todavía no está habilitado en este entorno. Podés
            entrar o crear tu cuenta únicamente con <strong className="text-ivory">huella / Face ID</strong>{" "}
            desde tu dispositivo.
          </p>
        </div>
      )}

      {authTab === "login" && (
        <form onSubmit={onLoginMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <div>
            <h2 className="font-display text-2xl text-ivory">Entrar a tu cuenta</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-mist">
              {emailEnabled
                ? "No necesitás contraseña: te enviamos un enlace temporal a tu email o podés entrar con la huella / Face ID de tu dispositivo."
                : "Entrá sin contraseña usando la huella, Face ID o PIN que activaste en este dispositivo."}
            </p>
          </div>

          {emailEnabled && (
            <>
              <label className="block text-xs text-mist">
                Tu email
                <input
                  required
                  type="email"
                  placeholder="tuemail@ejemplo.com"
                  value={loginEmail}
                  onChange={(e) => onChangeLoginEmail(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>

              <TurnstileWidget key="login-ts" onToken={onTurnstileToken} />
            </>
          )}

          <div className="flex flex-wrap gap-3">
            {emailEnabled && (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                <span>Enviar enlace a mi email</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onPasskeyLogin}
              className={`inline-flex min-h-[48px] items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-60 ${
                emailEnabled
                  ? "border hairline-gold bg-void text-gold hover:bg-elevated"
                  : "bg-crimson text-white hover:bg-[#dc1e63]"
              }`}
            >
              <Fingerprint className="h-4 w-4" />
              <span>Entrar con huella / Face ID</span>
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-mist">
            La opción de huella / Face ID funciona si ya la activaste antes en este dispositivo.
          </p>
        </form>
      )}

      {authTab === "register" && (
        <form onSubmit={onPreRegisterMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <div>
            <h2 className="font-display text-2xl text-ivory">
              Crear cuenta opcional antes de reservar
            </h2>
            <p className="mt-1.5 border-l-2 border-gold/60 pl-3 text-xs leading-relaxed text-mist">
              Sin privilegios hasta pagar: solo guarda tu perfil. Detectamos tu zona horaria
              automáticamente.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs text-mist">
              Cómo querés aparecer (Alias) *
              <input
                required
                placeholder="Ej. Lucas"
                value={alias}
                onChange={(e) => onChangeField("alias", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              {emailEnabled
                ? "Tu email (opcional si usás huella / Face ID)"
                : "Tu email (opcional, solo para tu perfil)"}
              <input
                type="email"
                placeholder="tuemail@ejemplo.com"
                value={email}
                onChange={(e) => onChangeField("email", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>

          <details className="border hairline-subtle bg-void/60 p-4">
            <summary className="cursor-pointer text-xs font-medium text-gold">
              Opciones adicionales (Telegram, zona horaria y notas)
            </summary>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-mist">
                  Usuario de Telegram (opcional)
                  <input
                    placeholder="@tuusuario"
                    value={telegramHandle}
                    onChange={(e) => onChangeField("telegramHandle", e.target.value)}
                    className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-surface px-3 text-sm text-ivory"
                  />
                </label>
                <label className="block text-xs text-mist">
                  Zona horaria
                  <TimezoneSelect
                    value={timezone}
                    onChange={(val) => onChangeField("timezone", val)}
                  />
                </label>
              </div>
              <label className="block text-xs text-mist">
                Notas de límites (opcional)
                <textarea
                  rows={2}
                  value={limitsNotes}
                  onChange={(e) => onChangeField("limitsNotes", e.target.value)}
                  className="mt-1.5 w-full border hairline-subtle bg-surface p-3 text-sm text-ivory"
                />
              </label>
            </div>
          </details>

          <TurnstileWidget key="reg-ts" onToken={onTurnstileToken} />

          <div className="flex flex-wrap gap-3">
            {emailEnabled && (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
              >
                <Mail className="h-4 w-4" />
                <span>Crear cuenta con mi email</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onRegisterPasskey("pre")}
              className={`inline-flex min-h-[48px] items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-60 ${
                emailEnabled
                  ? "border hairline-gold bg-void text-gold hover:bg-elevated"
                  : "bg-crimson text-white hover:bg-[#dc1e63]"
              }`}
            >
              <Fingerprint className="h-4 w-4" />
              <span>Crear con huella / Face ID</span>
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-mist">
            {emailEnabled
              ? "Si creás tu cuenta con email, este campo es obligatorio. Si elegís huella / Face ID, el email es opcional, pero sin él no podremos recuperarla si perdés el dispositivo."
              : "Para crear tu cuenta con huella / Face ID el email no es obligatorio. Tené en cuenta que sin recuperación por correo, si perdés tu dispositivo no podremos restaurar el acceso."}
          </p>
        </form>
      )}

      {authTab === "post_payment" && (
        <form onSubmit={onPostPaymentMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <div>
            <h2 className="font-display text-2xl text-ivory">
              Activar acceso con reserva confirmada
            </h2>
            {hasBookingParams ? (
              <p className="mt-2 inline-flex items-center gap-2 border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Tu reserva está vinculada automáticamente.{" "}
                  {emailEnabled
                    ? "Solo elegí tu alias y email."
                    : "Solo elegí tu alias y activá tu acceso con huella / Face ID."}
                </span>
              </p>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-mist">
                Cuando confirmás un pago, te aparece un enlace directo que vincula tu reserva
                automáticamente sin tener que escribir códigos.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs text-mist">
              Cómo querés aparecer (Alias) *
              <input
                required
                placeholder="Ej. Lucas"
                value={alias}
                onChange={(e) => onChangeField("alias", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              {emailEnabled
                ? "Tu email (opcional si usás huella / Face ID)"
                : "Tu email (opcional, solo para tu perfil)"}
              <input
                type="email"
                placeholder="tuemail@ejemplo.com"
                value={email}
                onChange={(e) => onChangeField("email", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>

          {!hasBookingParams && (
            <details className="border hairline-subtle bg-void/60 p-4">
              <summary className="cursor-pointer text-xs font-medium text-gold">
                Tengo un código manual de reserva (avanzado)
              </summary>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-mist">
                  ID de reserva
                  <input
                    placeholder="bk_..."
                    value={bookingId}
                    onChange={(e) => onChangeBookingId(e.target.value)}
                    className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-surface px-3 text-sm text-ivory"
                  />
                </label>
                <label className="block text-xs text-mist">
                  Código de seguridad (token)
                  <input
                    type="password"
                    value={statusToken}
                    onChange={(e) => onChangeStatusToken(e.target.value)}
                    className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-surface px-3 text-sm text-ivory"
                  />
                </label>
              </div>
            </details>
          )}

          <details className="border hairline-subtle bg-void/60 p-4">
            <summary className="cursor-pointer text-xs font-medium text-mist hover:text-ivory">
              Datos opcionales (Telegram y zona horaria)
            </summary>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs text-mist">
                Usuario de Telegram
                <input
                  placeholder="@tuusuario"
                  value={telegramHandle}
                  onChange={(e) => onChangeField("telegramHandle", e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] border hairline-subtle bg-surface px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-xs text-mist">
                Zona horaria
                <TimezoneSelect
                  value={timezone}
                  onChange={(val) => onChangeField("timezone", val)}
                />
              </label>
            </div>
          </details>

          {emailEnabled && <TurnstileWidget key="post-ts" onToken={onTurnstileToken} />}

          <div className="flex flex-wrap gap-3">
            {emailEnabled && (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
              >
                <Mail className="h-4 w-4" />
                <span>Enviar enlace a mi email</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onRegisterPasskey("post")}
              className={`inline-flex min-h-[48px] items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-60 ${
                emailEnabled
                  ? "border hairline-gold bg-void text-gold hover:bg-elevated"
                  : "bg-crimson text-white hover:bg-[#dc1e63]"
              }`}
            >
              <Fingerprint className="h-4 w-4" />
              <span>Activar con huella / Face ID</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
