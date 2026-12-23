"use client";

import React, { useState } from "react";

export interface AdminSessionType {
  id: string;
  slug: string;
  title: string;
  description: string;
  duration_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  default_capacity: number;
  require_throne_tribute?: number;
  throne_item_name: string;
  throne_item_url: string;
  expected_amount_minor: number;
  expected_currency: string;
  is_active: number;
  bookings_count?: number;
}

export interface AdminTemplate {
  id: string;
  session_type_id: string;
  day_of_week: number;
  start_time_ar: string;
  end_time_ar: string;
  capacity_override: number | null;
}

export interface AdminException {
  id: string;
  session_type_id: string | null;
  date_ar: string;
  is_closed: number;
  start_time_ar: string | null;
  end_time_ar: string | null;
  capacity_override: number | null;
  reason: string | null;
  host_timezone?: string | null;
  host_location_label?: string | null;
}

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

interface AdminScheduleTabsProps {
  tab: "sessions" | "templates" | "exceptions";
  sessionTypes: AdminSessionType[];
  templates: AdminTemplate[];
  exceptions: AdminException[];
  onFeedback: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminScheduleTabs({
  tab,
  sessionTypes,
  templates,
  exceptions,
  onFeedback,
  onRefresh,
}: AdminScheduleTabsProps) {
  const [stForm, setStForm] = useState({
    slug: "",
    title: "",
    description: "",
    durationMinutes: 30,
    bufferMinutes: 15,
    minNoticeHours: 2,
    defaultCapacity: 1,
    throneItemName: "",
    throneItemUrl: "https://throne.com/goddessjuli",
    expectedAmountEur: 30,
    expectedCurrency: "EUR",
  });

  const [tplForm, setTplForm] = useState({
    sessionTypeId: sessionTypes[0]?.id ?? "",
    dayOfWeek: 1,
    startTimeAr: "18:00",
    endTimeAr: "21:00",
    capacityOverride: "",
  });

  const [exForm, setExForm] = useState({
    sessionTypeId: "",
    dateAr: "",
    isClosed: true,
    startTimeAr: "18:00",
    endTimeAr: "20:00",
    capacityOverride: "",
    reason: "",
  });

  const handleCreateSessionType = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/session-types", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...stForm,
        expectedAmountMinor: Math.round(Number(stForm.expectedAmountEur) * 100),
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Tipo de sesión guardado." : json.error || "Error al guardar.");
    if (json.ok) await onRefresh();
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionTypeId: tplForm.sessionTypeId || sessionTypes[0]?.id,
        dayOfWeek: Number(tplForm.dayOfWeek),
        startTimeAr: tplForm.startTimeAr,
        endTimeAr: tplForm.endTimeAr,
        capacityOverride: tplForm.capacityOverride ? Number(tplForm.capacityOverride) : null,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Franja semanal creada." : json.error || "Error al crear franja.");
    if (json.ok) await onRefresh();
  };

  const handleDeleteTemplate = async (id: string) => {
    await fetch(`/api/admin/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  };

  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/exceptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionTypeId: exForm.sessionTypeId || null,
        dateAr: exForm.dateAr,
        isClosed: exForm.isClosed,
        startTimeAr: exForm.isClosed ? null : exForm.startTimeAr,
        endTimeAr: exForm.isClosed ? null : exForm.endTimeAr,
        capacityOverride: exForm.capacityOverride ? Number(exForm.capacityOverride) : null,
        reason: exForm.reason || null,
      }),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    onFeedback(json.ok ? "Excepción guardada." : json.error || "Error al crear excepción.");
    if (json.ok) await onRefresh();
  };

  const handleDeleteException = async (id: string) => {
    await fetch(`/api/admin/exceptions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  };

  if (tab === "sessions") {
    return (
      <section className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          {sessionTypes.map((st) => {
            const isPlaceholder = st.throne_item_name.includes("[COMPLETAR POR JULI:");
            return (
              <div key={st.id} className="border hairline-subtle bg-surface p-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-ivory">
                    {st.title} ({st.duration_minutes} min, buffer {st.buffer_minutes} min, cap.{" "}
                    {st.default_capacity})
                  </p>
                  <span className="border hairline-gold px-2 py-0.5 text-[11px] uppercase text-gold">
                    {st.is_active ? "Activa" : "Inactiva"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gold">
                  Throne: {st.throne_item_name} — {(st.expected_amount_minor / 100).toFixed(2)}{" "}
                  {st.expected_currency}
                </p>
                {isPlaceholder && (
                  <p className="mt-1 text-xs text-crimson-bright">
                    Bloqueada en calendario público hasta reemplazar el artículo placeholder por uno real de Throne.
                  </p>
                )}
                <p className="mt-1 break-all text-xs text-mist">{st.throne_item_url}</p>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleCreateSessionType} className="space-y-3 border hairline-gold bg-surface p-6 lg:col-span-6">
          <h2 className="font-display text-2xl">Nuevo tipo de sesión</h2>
          <input
            required
            placeholder="Título (ej. Videollamada 30 min)"
            value={stForm.title}
            onChange={(e) => setStForm({ ...stForm, title: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          />
          <input
            required
            placeholder="Slug (ej. videollamada-30)"
            value={stForm.slug}
            onChange={(e) => setStForm({ ...stForm, slug: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          />
          <input
            required
            placeholder="Nombre exacto del artículo en Throne"
            value={stForm.throneItemName}
            onChange={(e) => setStForm({ ...stForm, throneItemName: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          />
          <input
            required
            type="url"
            placeholder="URL del artículo en Throne"
            value={stForm.throneItemUrl}
            onChange={(e) => setStForm({ ...stForm, throneItemUrl: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-mist">
              Duración (min)
              <input
                type="number"
                min={5}
                value={stForm.durationMinutes}
                onChange={(e) => setStForm({ ...stForm, durationMinutes: Number(e.target.value) })}
                className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Buffer (min)
              <input
                type="number"
                min={0}
                value={stForm.bufferMinutes}
                onChange={(e) => setStForm({ ...stForm, bufferMinutes: Number(e.target.value) })}
                className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Capacidad (default 1)
              <input
                type="number"
                min={1}
                value={stForm.defaultCapacity}
                onChange={(e) => setStForm({ ...stForm, defaultCapacity: Number(e.target.value) })}
                className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
            <label className="text-xs text-mist">
              Precio esperado ({stForm.expectedCurrency})
              <input
                type="number"
                min={1}
                step="0.01"
                value={stForm.expectedAmountEur}
                onChange={(e) => setStForm({ ...stForm, expectedAmountEur: Number(e.target.value) })}
                className="mt-1 w-full min-h-[40px] border hairline-subtle bg-void px-3 text-sm text-ivory"
              />
            </label>
          </div>
          <button type="submit" className="min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase text-white">
            Guardar tipo de sesión
          </button>
        </form>
      </section>
    );
  }

  if (tab === "templates") {
    return (
      <section className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-7">
          {templates.map((t) => (
            <div key={t.id} className="flex items-center justify-between border hairline-subtle bg-surface px-4 py-3 text-sm">
              <span>
                {DAY_NAMES[t.day_of_week]} · {t.start_time_ar}–{t.end_time_ar} ART
                {t.capacity_override ? ` (cap. ${t.capacity_override})` : ""}
              </span>
              <button
                type="button"
                onClick={() => handleDeleteTemplate(t.id)}
                className="text-xs text-crimson-bright hover:underline"
              >
                Quitar
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreateTemplate} className="space-y-3 border hairline-gold bg-surface p-6 lg:col-span-5">
          <h2 className="font-display text-2xl">Agregar franja semanal</h2>
          <select
            value={tplForm.sessionTypeId || sessionTypes[0]?.id || ""}
            onChange={(e) => setTplForm({ ...tplForm, sessionTypeId: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          >
            {sessionTypes.map((st) => (
              <option key={st.id} value={st.id}>
                {st.title}
              </option>
            ))}
          </select>
          <select
            value={tplForm.dayOfWeek}
            onChange={(e) => setTplForm({ ...tplForm, dayOfWeek: Number(e.target.value) })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          >
            {DAY_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="time"
              value={tplForm.startTimeAr}
              onChange={(e) => setTplForm({ ...tplForm, startTimeAr: e.target.value })}
              className="min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
            />
            <input
              type="time"
              value={tplForm.endTimeAr}
              onChange={(e) => setTplForm({ ...tplForm, endTimeAr: e.target.value })}
              className="min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
            />
          </div>
          <input
            type="number"
            min={1}
            placeholder="Capacidad override (vacío = default)"
            value={tplForm.capacityOverride}
            onChange={(e) => setTplForm({ ...tplForm, capacityOverride: e.target.value })}
            className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
          />
          <button type="submit" className="min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase text-white">
            Agregar franja
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="space-y-2 lg:col-span-7">
        {exceptions.map((ex) => (
          <div key={ex.id} className="flex items-center justify-between border hairline-subtle bg-surface px-4 py-3 text-sm">
            <span>
              {ex.date_ar} — {ex.is_closed ? "CERRADO" : `${ex.start_time_ar}–${ex.end_time_ar} ART`}
              {ex.reason ? ` (${ex.reason})` : ""}
            </span>
            <button
              type="button"
              onClick={() => handleDeleteException(ex.id)}
              className="text-xs text-crimson-bright hover:underline"
            >
              Quitar
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreateException} className="space-y-3 border hairline-gold bg-surface p-6 lg:col-span-5">
        <h2 className="font-display text-2xl">Nueva excepción</h2>
        <input
          required
          type="date"
          value={exForm.dateAr}
          onChange={(e) => setExForm({ ...exForm, dateAr: e.target.value })}
          className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
        />
        <label className="flex items-center gap-2 text-xs text-mist">
          <input
            type="checkbox"
            checked={exForm.isClosed}
            onChange={(e) => setExForm({ ...exForm, isClosed: e.target.checked })}
          />
          Cerrar fecha completa
        </label>
        {!exForm.isClosed && (
          <div className="grid grid-cols-2 gap-3">
            <input
              type="time"
              value={exForm.startTimeAr}
              onChange={(e) => setExForm({ ...exForm, startTimeAr: e.target.value })}
              className="min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
            />
            <input
              type="time"
              value={exForm.endTimeAr}
              onChange={(e) => setExForm({ ...exForm, endTimeAr: e.target.value })}
              className="min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
            />
          </div>
        )}
        <input
          placeholder="Motivo (opcional)"
          value={exForm.reason}
          onChange={(e) => setExForm({ ...exForm, reason: e.target.value })}
          className="w-full min-h-[42px] border hairline-subtle bg-void px-3 text-sm"
        />
        <button type="submit" className="min-h-[44px] bg-crimson px-5 text-xs font-semibold uppercase text-white">
          Guardar excepción
        </button>
      </form>
    </section>
  );
}
