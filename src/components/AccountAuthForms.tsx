"use client";

import React from "react";
import { KeyRound, LogIn, Mail } from "lucide-react";
import { TimezoneSelect } from "./TimezoneSelect";
import { TurnstileWidget } from "./TurnstileWidget";

interface AccountAuthFormsProps {
  authTab: "login" | "register" | "post_payment";
  onChangeTab: (tab: "login" | "register" | "post_payment") => void;
  loginEmail: string;
  onChangeLoginEmail: (val: string) => void;
  bookingId: string;
  onChangeBookingId: (val: string) => void;
  statusToken: string;
  onChangeStatusToken: (val: string) => void;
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
  loginEmail,
  onChangeLoginEmail,
  bookingId,
  onChangeBookingId,
  statusToken,
  onChangeStatusToken,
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
            ["login", "Ya tengo acceso"],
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

      {authTab === "login" && (
        <form onSubmit={onLoginMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <h2 className="font-display text-2xl text-ivory">Entrar a tu cuenta</h2>
          <label className="block text-xs text-mist">
            Email registrado
            <input
              required
              type="email"
              value={loginEmail}
              onChange={(e) => onChangeLoginEmail(e.target.value)}
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>

          <TurnstileWidget key="login-ts" onToken={onTurnstileToken} />

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              <span>Enviar enlace mágico</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onPasskeyLogin}
              className="inline-flex min-h-[48px] items-center gap-2 border hairline-gold bg-void px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold hover:bg-elevated disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              <span>Entrar con Passkey</span>
            </button>
          </div>
        </form>
      )}

      {authTab === "register" && (
        <form onSubmit={onPreRegisterMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
          <h2 className="font-display text-2xl text-ivory">
            Crear cuenta opcional antes de reservar
          </h2>
          <p className="border-l-2 border-gold/60 pl-3 text-xs leading-relaxed text-mist">
            Sin privilegios hasta pagar: esta cuenta solo guarda tu alias, zona horaria y límites.
            No habilita Telegram ni da prioridad en la agenda.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs text-mist">
              Alias *
              <input
                required
                value={alias}
                onChange={(e) => onChangeField("alias", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Email (obligatorio para enlace mágico; opcional con passkey)
              <input
                type="email"
                value={email}
                onChange={(e) => onChangeField("email", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Usuario de Telegram (opcional)
              <input
                placeholder="@tuusuario"
                value={telegramHandle}
                onChange={(e) => onChangeField("telegramHandle", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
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
              rows={3}
              value={limitsNotes}
              onChange={(e) => onChangeField("limitsNotes", e.target.value)}
              className="mt-1.5 w-full border hairline-subtle bg-void p-3 text-sm text-ivory"
            />
          </label>

          <TurnstileWidget onToken={onTurnstileToken} />

          <p className="text-xs leading-relaxed text-mist">
            Si elegís Passkey sin email y perdés tu dispositivo, no podremos recuperar la cuenta.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              <span>Crear con enlace mágico</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRegisterPasskey("pre")}
              className="inline-flex min-h-[48px] items-center gap-2 border hairline-gold bg-void px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold hover:bg-elevated disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              <span>Crear con Passkey</span>
            </button>
          </div>
        </form>
      )}

      {authTab === "post_payment" && (
        <form onSubmit={onPostPaymentMagic} className="mt-6 space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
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
                onChange={(e) => onChangeBookingId(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Token de reserva *
              <input
                required
                type="password"
                value={statusToken}
                onChange={(e) => onChangeStatusToken(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Alias *
              <input
                required
                value={alias}
                onChange={(e) => onChangeField("alias", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Zona horaria
              <TimezoneSelect
                value={timezone}
                onChange={(val) => onChangeField("timezone", val)}
              />
            </label>
            <label className="block text-xs text-mist">
              Email (requerido para enlace mágico)
              <input
                type="email"
                value={email}
                onChange={(e) => onChangeField("email", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="block text-xs text-mist">
              Usuario de Telegram
              <input
                placeholder="@tuusuario"
                value={telegramHandle}
                onChange={(e) => onChangeField("telegramHandle", e.target.value)}
                className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>
          <TurnstileWidget key="post-ts" onToken={onTurnstileToken} />
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[48px] items-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              <span>Enviar enlace mágico</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRegisterPasskey("post")}
              className="inline-flex min-h-[48px] items-center gap-2 border hairline-gold bg-void px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-gold hover:bg-elevated disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              <span>Vincular Passkey</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
