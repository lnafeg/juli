"use client";

import React, { useState } from "react";
import { AdminConfirmButton } from "./AdminConfirmButton";
import type { AdminSessionType } from "./AdminScheduleTabs";
import {
  formatMoney,
  getSessionMissingRequirements,
  getSessionPreviewTributeText,
  isPlaceholderText,
  isSessionReadyToPublish,
  isThroneProfileOnlyUrl,
} from "@/lib/admin-labels";

interface AdminSessionsPanelProps {
  sessionTypes: AdminSessionType[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
  onGoToAgenda: () => void;
}

interface SessionFormState {
  id?: string;
  slug?: string;
  title: string;
  description: string;
  durationMinutes: number;
  requireThroneTribute: boolean;
  throneItemName: string;
  throneItemUrl: string;
  expectedAmount: string;
  expectedCurrency: string;
  bufferMinutes: number;
  minNoticeHours: number;
  defaultCapacity: number;
  isActive: boolean;
}

const EMPTY_FORM: SessionFormState = {
  title: "",
  description: "",
  durationMinutes: 15,
  requireThroneTribute: true,
  throneItemName: "",
  throneItemUrl: "",
  expectedAmount: "",
  expectedCurrency: "EUR",
  bufferMinutes: 0,
  minNoticeHours: 1,
  defaultCapacity: 1,
  isActive: false,
};

const QUICK_DURATION_OPTIONS = [
  { minutes: 15, label: "Flexible (~15 min)" },
  { minutes: 30, label: "~30 min" },
  { minutes: 45, label: "~45 min" },
  { minutes: 60, label: "~60 min" },
] as const;

export function AdminSessionsPanel({
  sessionTypes,
  onFeedback,
  onRefresh,
  onGoToAgenda,
}: AdminSessionsPanelProps) {
  const [form, setForm] = useState<SessionFormState>(EMPTY_FORM);
  const [showForm, setShowForm] = useState(sessionTypes.length > 0);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadForEdit = (st: AdminSessionType) => {
    setShowForm(true);
    setForm({
      id: st.id,
      slug: st.slug,
      title: st.title,
      description: isPlaceholderText(st.description) ? "" : st.description,
      durationMinutes: st.duration_minutes,
      requireThroneTribute: st.require_throne_tribute !== 0,
      throneItemName: isPlaceholderText(st.throne_item_name) ? "" : st.throne_item_name,
      throneItemUrl: isThroneProfileOnlyUrl(st.throne_item_url) ? "" : st.throne_item_url,
      expectedAmount:
        st.expected_amount_minor > 0 ? (st.expected_amount_minor / 100).toFixed(2) : "",
      expectedCurrency: st.expected_currency || "EUR",
      bufferMinutes: st.buffer_minutes,
      minNoticeHours: st.min_notice_hours,
      defaultCapacity: st.default_capacity,
      isActive: st.is_active === 1,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const amountMinor = Math.round(Number(form.expectedAmount.replace(",", ".")) * 100);
      const res = await fetch("/api/admin/session-types", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: form.id,
          slug: form.slug,
          title: form.title,
          description: form.description,
          durationMinutes: Number(form.durationMinutes),
          bufferMinutes: Number(form.bufferMinutes),
          minNoticeHours: Number(form.minNoticeHours),
          defaultCapacity: Number(form.defaultCapacity),
          requireThroneTribute: form.requireThroneTribute,
          throneItemName: form.requireThroneTribute ? form.throneItemName : "",
          throneItemUrl: form.requireThroneTribute ? form.throneItemUrl : "",
          expectedAmountMinor: form.requireThroneTribute ? amountMinor : 100,
          expectedCurrency: form.expectedCurrency,
          isActive: form.isActive && canActivateForm,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo guardar la sesión.");
        return;
      }
      onFeedback(
        form.id
          ? `Sesión «${form.title}» actualizada.`
          : `Sesión «${form.title}» creada.`
      );
      setForm(EMPTY_FORM);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (st: AdminSessionType) => {
    const res = await fetch(`/api/admin/session-types?id=${encodeURIComponent(st.id)}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      onFeedback(json.error || "No se pudo eliminar la sesión.");
      return;
    }
    if (form.id === st.id) setForm(EMPTY_FORM);
    onFeedback(`Sesión «${st.title}» eliminada.`);
    await onRefresh();
  };

  const handleToggleActive = async (st: AdminSessionType) => {
    const nextActive = st.is_active !== 1;
    if (nextActive && !isSessionReadyToPublish(st)) {
      loadForEdit(st);
      onFeedback(
        `Antes de activar «${st.title}», completá: ${getSessionMissingRequirements(st).join(", ")}.`
      );
      return;
    }

    setTogglingId(st.id);
    try {
      const res = await fetch("/api/admin/session-types", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: st.id,
          slug: st.slug,
          title: st.title,
          description: st.description,
          durationMinutes: st.duration_minutes,
          bufferMinutes: st.buffer_minutes,
          minNoticeHours: st.min_notice_hours,
          defaultCapacity: st.default_capacity,
          requireThroneTribute: st.require_throne_tribute !== 0,
          throneItemName: st.throne_item_name,
          throneItemUrl: st.throne_item_url,
          expectedAmountMinor: st.expected_amount_minor,
          expectedCurrency: st.expected_currency,
          isActive: nextActive,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onFeedback(json.error || "No se pudo cambiar el estado.");
        return;
      }
      onFeedback(
        nextActive
          ? `Sesión «${st.title}» activada. Ahora ya podés liberar fechas para ella en Agenda.`
          : `Sesión «${st.title}» pausada. No se mostrarán nuevos horarios para reservar.`
      );
      await onRefresh();
    } finally {
      setTogglingId(null);
    }
  };

  const previewAmountMinor = Math.round(
    (Number(form.expectedAmount.replace(",", ".")) || 0) * 100
  );
  const formMissingReasons = getSessionMissingRequirements({
    description: form.description,
    require_throne_tribute: form.requireThroneTribute ? 1 : 0,
    throne_item_name: form.throneItemName,
    throne_item_url: form.throneItemUrl,
    expected_amount_minor: previewAmountMinor,
  });
  const canActivateForm = formMissingReasons.length === 0;
  const missingPreviewAmount =
    form.requireThroneTribute && (!Number.isFinite(previewAmountMinor) || previewAmountMinor <= 0);
  const previewTributeText = getSessionPreviewTributeText({
    requireThroneTribute: form.requireThroneTribute,
    amountMinor: previewAmountMinor,
    currency: form.expectedCurrency,
  });

  if (sessionTypes.length === 0 && !showForm) {
    return (
      <section className="mt-8 border hairline-gold bg-surface/50 px-6 py-12 text-center">
        <h2 className="font-display text-3xl text-ivory">Todavía no tenés sesiones</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-mist">
          Cuando crees tu primera sesión y la actives, vas a poder abrir fechas en el calendario.
        </p>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="mt-6 inline-flex min-h-[48px] items-center justify-center bg-crimson px-7 text-sm font-medium text-white hover:bg-[#dc1e63]"
        >
          Crear mi primera sesión
        </button>
      </section>
    );
  }

  return (
    <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
      {/* Lista de sesiones existentes */}
      <section aria-labelledby="sessions-list-heading" className="space-y-4 lg:col-span-6">
        <div className="border-b hairline-gold pb-3">
          <h2 id="sessions-list-heading" className="font-display text-3xl text-ivory">
            Tus sesiones
          </h2>
          <p className="mt-1 text-sm text-mist">
            Completá los datos reales y activá cada sesión antes de liberar fechas en Agenda.
          </p>
        </div>

        {sessionTypes.length === 0 ? (
          <p className="text-sm text-mist">
            Todavía no cargaste ningún tipo de sesión. Creá la primera con el formulario.
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
            {sessionTypes.map((st) => {
              const needsThrone = st.require_throne_tribute !== 0;
              const missingDesc = isPlaceholderText(st.description);
              const missingItemName = needsThrone && isPlaceholderText(st.throne_item_name);
              const profileOnlyUrl = needsThrone && isThroneProfileOnlyUrl(st.throne_item_url);
              const missingAmount =
                needsThrone &&
                !(Number.isFinite(st.expected_amount_minor) && st.expected_amount_minor > 0);
              const missingReasons = getSessionMissingRequirements(st);
              const ready = missingReasons.length === 0;
              const isActive = st.is_active === 1;
              const bookingsCount = Number(st.bookings_count ?? 0);
              const hasBookings = bookingsCount > 0;

              return (
                <li key={st.id} className="space-y-3 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="font-display text-2xl text-ivory">{st.title}</h3>
                      <p className="text-sm text-mist">
                        Turno orientativo: {st.duration_minutes} min (flexible) ·{" "}
                        {needsThrone
                          ? missingAmount
                            ? "Falta indicar el importe del tributo"
                            : missingItemName || profileOnlyUrl
                              ? `Importe de referencia: ${formatMoney(st.expected_amount_minor, st.expected_currency)} (sin artículo confirmado)`
                              : `Tributo Throne: ${formatMoney(st.expected_amount_minor, st.expected_currency)}`
                          : "Sin tributo automático por Throne"}
                      </p>
                    </div>
                    <span
                      className={`border px-2.5 py-1 text-xs font-medium ${
                        isActive && ready
                          ? "border-gold text-gold"
                          : "hairline-subtle text-mist"
                      }`}
                    >
                      {isActive && ready ? "Activa" : "Pausada"}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-ivory/90">
                    {missingDesc
                      ? "Falta escribir la descripción real que verán los visitantes."
                      : st.description}
                  </p>

                  {needsThrone && (
                    <div className="space-y-1 text-sm">
                      <p className="text-gold">
                        Artículo en Throne:{" "}
                        {missingItemName ? "Pendiente de cargar" : st.throne_item_name}
                      </p>
                      {st.throne_item_url && (
                        <p className="break-all text-xs text-mist">
                          Enlace:{" "}
                          {profileOnlyUrl ? (
                            <span className="text-[#fca5a5]">
                              {st.throne_item_url} (solo perfil — falta el enlace del artículo)
                            </span>
                          ) : st.throne_item_url.startsWith("https://") ? (
                            <a
                              href={st.throne_item_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline underline-offset-2 hover:text-gold"
                            >
                              {st.throne_item_url}
                            </a>
                          ) : (
                            <span>{st.throne_item_url}</span>
                          )}
                        </p>
                      )}
                    </div>
                  )}

                  {!ready && (
                    <p className="border-l-2 border-[#f87171] pl-3 text-sm text-[#fca5a5]">
                      No se publica en la web. Falta: {missingReasons.join(", ")}.
                    </p>
                  )}

                  {hasBookings && (
                    <p className="border-l-2 border-gold/60 pl-3 text-xs text-mist">
                      Esta sesión tiene reservas registradas: pausala o archivala para conservar el historial.
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    {ready ? (
                      <>
                        <button
                          type="button"
                          onClick={() => loadForEdit(st)}
                          className="min-h-[44px] border hairline-gold px-4 text-sm text-gold hover:bg-elevated"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === st.id}
                          onClick={() => handleToggleActive(st)}
                          className="min-h-[44px] border hairline-subtle px-4 text-sm text-ivory hover:border-gold disabled:opacity-50"
                        >
                          {isActive ? (hasBookings ? "Archivar / Pausar" : "Pausar") : "Activar"}
                        </button>
                        {isActive && (
                          <button
                            type="button"
                            onClick={onGoToAgenda}
                            className="min-h-[44px] px-2 text-sm text-gold underline-offset-4 hover:underline"
                          >
                            Liberar fechas →
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => loadForEdit(st)}
                        className="min-h-[44px] border hairline-gold px-4 text-sm font-medium text-gold hover:bg-elevated"
                      >
                        Completar para activar
                      </button>
                    )}
                    {!hasBookings && (
                      <AdminConfirmButton
                        label="Eliminar"
                        confirmLabel="Sí, eliminar"
                        className="min-h-[44px] border border-[#f87171]/60 px-4 text-sm text-[#fca5a5] hover:bg-[#7f1d1d]/30"
                        onConfirm={() => handleDelete(st)}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Formulario en lenguaje de Juli */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 border-t hairline-gold pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-3xl text-ivory">
            {form.id ? "Editar sesión" : "Nueva sesión"}
          </h2>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="min-h-[44px] px-2 text-sm text-mist underline-offset-4 hover:text-ivory hover:underline"
            >
              Cancelar edición
            </button>
          )}
        </div>
        <p className="text-xs text-mist">Los campos con * son obligatorios.</p>

        <div className="space-y-4">
          <label className="block text-sm text-mist">
            Nombre de la sesión *
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ej. Videollamada 1 a 1"
              className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
            />
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm text-mist">
              Duración del turno (solo para separar horarios — vos decidís cuánto dura)
            </legend>
            <div className="flex flex-wrap gap-2">
              {QUICK_DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.minutes}
                  type="button"
                  aria-pressed={form.durationMinutes === opt.minutes}
                  onClick={() => setForm({ ...form, durationMinutes: opt.minutes })}
                  className={`min-h-[42px] border px-3.5 text-xs ${
                    form.durationMinutes === opt.minutes
                      ? "border-gold bg-elevated font-medium text-ivory"
                      : "hairline-subtle text-mist hover:text-ivory"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-mist">
              No te obliga a nada: una videollamada puede durar 20 segundos o 15 minutos, vos mandás.
            </p>
          </fieldset>

          <label className="block text-sm text-mist">
            Descripción para quien reserva *
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Contá qué incluye la sesión, por qué plataforma se hace y qué esperás."
              className="mt-1.5 w-full border hairline-subtle bg-void p-3 text-sm text-ivory placeholder:text-mist/50"
            />
          </label>

          <fieldset className="space-y-2 border-t hairline-subtle pt-4">
            <legend className="text-sm font-medium text-ivory">
              Tarifa / artículo de Throne para esta sesión
            </legend>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                aria-pressed={form.requireThroneTribute}
                onClick={() => setForm({ ...form, requireThroneTribute: true })}
                className={`min-h-[44px] border px-5 text-sm font-medium ${
                  form.requireThroneTribute
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Cobrar artículo de Throne
              </button>
              <button
                type="button"
                aria-pressed={!form.requireThroneTribute}
                onClick={() => setForm({ ...form, requireThroneTribute: false })}
                className={`min-h-[44px] border px-5 text-sm font-medium ${
                  !form.requireThroneTribute
                    ? "border-gold bg-elevated text-ivory"
                    : "hairline-subtle text-mist hover:text-ivory"
                }`}
              >
                Sin tarifa extra (ej. tras In1tial)
              </button>
            </div>
          </fieldset>

          {form.requireThroneTribute && (
            <div className="space-y-4 border-l border-gold/40 pl-4">
              <label className="block text-sm text-mist">
                Nombre exacto del artículo en Throne *
                <input
                  required
                  value={form.throneItemName}
                  onChange={(e) => setForm({ ...form, throneItemName: e.target.value })}
                  placeholder="Ej. In1tial"
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                />
              </label>

              <label className="block text-sm text-mist">
                Enlace del artículo en Throne *
                <input
                  required
                  type="url"
                  value={form.throneItemUrl}
                  onChange={(e) => setForm({ ...form, throneItemUrl: e.target.value })}
                  placeholder="https://throne.com/goddessjuli/item/..."
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-sm text-mist">
                  Tributo exacto * (referencia inicial: 30,85 €)
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Ej. 30.85"
                    value={form.expectedAmount}
                    onChange={(e) => setForm({ ...form, expectedAmount: e.target.value })}
                    className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory placeholder:text-mist/50"
                  />
                </label>
                <label className="block text-sm text-mist">
                  Moneda *
                  <select
                    value={form.expectedCurrency}
                    onChange={(e) => setForm({ ...form, expectedCurrency: e.target.value })}
                    className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD</option>
                    <option value="ARS">ARS</option>
                    <option value="GBP">GBP</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <details className="border-t hairline-subtle pt-4">
            <summary className="min-h-[44px] cursor-pointer py-2 text-sm text-gold hover:text-ivory">
              Más opciones (minutos exactos, descanso, aviso mínimo y cupo)
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm text-mist">
                Minutos del bloque
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={form.durationMinutes}
                  onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-sm text-mist">
                Descanso entre turnos (min)
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={form.bufferMinutes}
                  onChange={(e) => setForm({ ...form, bufferMinutes: Number(e.target.value) })}
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-sm text-mist">
                Aviso mínimo (horas antes)
                <input
                  type="number"
                  min={0}
                  max={336}
                  value={form.minNoticeHours}
                  onChange={(e) => setForm({ ...form, minNoticeHours: Number(e.target.value) })}
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
              <label className="block text-sm text-mist">
                Personas por horario
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={form.defaultCapacity}
                  onChange={(e) => setForm({ ...form, defaultCapacity: Number(e.target.value) })}
                  className="mt-1.5 w-full min-h-[44px] border hairline-subtle bg-void px-3 text-sm text-ivory"
                />
              </label>
            </div>
          </details>

          <div className="space-y-2">
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-ivory">
              <input
                type="checkbox"
                checked={form.isActive && canActivateForm}
                disabled={!canActivateForm}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-5 w-5 accent-[#c91858] disabled:opacity-40"
              />
              <span className={!canActivateForm ? "text-mist" : "text-ivory"}>
                Dejar esta sesión activa al guardar
              </span>
            </label>
            {!canActivateForm && (
              <div className="border-l-2 border-[#f87171] pl-3 text-sm text-[#fca5a5]">
                <p className="font-medium">Para activar la sesión falta:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                  {formMissingReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Vista previa de lo que verá el cliente */}
        <div className="border-l-2 border-gold/70 bg-surface/60 px-4 py-3 text-sm">
          <p className="text-xs text-gold">Así lo verá quien reserve</p>
          <p className="mt-1 font-display text-2xl text-ivory">
            {form.title.trim() || "Nombre de la sesión"}
          </p>
          <p className={missingPreviewAmount ? "text-[#fca5a5]" : "text-mist"}>
            Turno orientativo {form.durationMinutes || 15} min (flexible) · {previewTributeText}
          </p>
          {form.description.trim() && (
            <p className="mt-1.5 text-ivory/90">{form.description.trim()}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] w-full bg-crimson px-6 text-sm font-medium text-white hover:bg-[#dc1e63] disabled:opacity-60"
        >
          {saving ? "Guardando…" : form.id ? "Guardar cambios" : "Crear sesión"}
        </button>
      </form>
    </div>
  );
}
