"use client";

import React, { useState } from "react";
import { LogOut, ShieldCheck, Trash2 } from "lucide-react";

export interface LinkedBookingDTO {
  id: string;
  slot_start_utc: string;
  slot_date_ar: string;
  status: string;
  expected_item_name: string;
}

interface AccountProfileEditorProps {
  alias: string;
  email: string;
  telegramHandle: string;
  timezone: string;
  limitsNotes: string;
  bookings: LinkedBookingDTO[];
  busy: boolean;
  onChangeField: (
    field: "alias" | "email" | "telegramHandle" | "timezone" | "limitsNotes",
    value: string
  ) => void;
  onSave: (e: React.FormEvent) => void;
  onLogout: () => void;
  onDelete: () => void;
}

export function AccountProfileEditor({
  alias,
  email,
  telegramHandle,
  timezone,
  limitsNotes,
  bookings,
  busy,
  onChangeField,
  onSave,
  onLogout,
  onDelete,
}: AccountProfileEditorProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="mt-8 space-y-8">
      <form onSubmit={onSave} className="space-y-5 border hairline-gold bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline-subtle pb-4">
          <div className="flex items-center gap-2 text-gold">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-display text-2xl text-ivory">Tus datos mínimos</h2>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 border hairline-subtle px-3 text-xs text-mist hover:text-ivory"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Salir</span>
          </button>
        </div>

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
            Email (opcional)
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

          <label className="block text-xs text-mist">
            Zona horaria
            <input
              value={timezone}
              onChange={(e) => onChangeField("timezone", e.target.value)}
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
            />
          </label>
        </div>

        <label className="block text-xs text-mist">
          Notas de límites y preferencias
          <textarea
            rows={4}
            value={limitsNotes}
            onChange={(e) => onChangeField("limitsNotes", e.target.value)}
            className="mt-1.5 w-full border hairline-subtle bg-void p-3 text-sm text-ivory"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[48px] items-center bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63] disabled:opacity-60"
        >
          {busy ? "Guardando..." : "Guardar cambios"}
        </button>
      </form>

      {bookings.length > 0 && (
        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="font-display text-2xl text-ivory">Tus reservas vinculadas</h2>
          <ul className="mt-4 divide-y divide-white/10 text-sm">
            {bookings.map((b) => (
              <li key={b.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span className="text-ivory">
                  {b.slot_date_ar} — {b.expected_item_name}
                </span>
                <span className="text-xs uppercase tracking-[0.14em] text-gold">{b.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="border border-crimson/40 bg-void p-6">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ivory">
          Borrar cuenta y datos
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-mist">
          Elimina inmediatamente tu perfil, alias, email, Telegram, notas de límites, passkeys y
          sesiones activas. Esta acción no se puede deshacer.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 border border-crimson/60 px-4 py-2 text-xs font-medium text-ivory hover:bg-crimson/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Quiero borrar mi cuenta y datos</span>
          </button>
        ) : (
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              className="inline-flex min-h-[44px] items-center bg-crimson px-5 py-2 text-xs font-semibold uppercase text-white"
            >
              Confirmar borrado definitivo
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="inline-flex min-h-[44px] items-center border hairline-subtle px-4 py-2 text-xs text-mist"
            >
              Cancelar
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
