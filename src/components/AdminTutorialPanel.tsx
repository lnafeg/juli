"use client";

import React from "react";
import { CrownMonogram } from "./CrownMonogram";
import { ADMIN_TAB_PATHS, type AdminTabId } from "@/lib/admin-routes";

interface AdminTutorialPanelProps {
  onNavigate: (tab: AdminTabId) => void;
}

interface TutorialStep {
  number: number;
  title: string;
  routeLabel: string;
  tab: AdminTabId;
  body: string;
  ctaLabel: string;
}

const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    number: 1,
    title: "Entrar y revisar lo pendiente",
    routeLabel: "/admin/hoy/",
    tab: "today",
    body: "En Hoy ves solo lo que requiere tu decisión ahora: pagos por revisar, tu próxima cita y acceso rápido para abrir fechas.",
    ctaLabel: "Ir a Hoy",
  },
  {
    number: 2,
    title: "Crear tus sesiones y abrir fechas",
    routeLabel: ADMIN_TAB_PATHS.agenda,
    tab: "agenda",
    body: "Todo está junto en Agenda: en «Mis sesiones» cargás el artículo de Throne (la duración es flexible, vos decidís cuánto dura) y en «Fechas abiertas» elegís el día y la hora.",
    ctaLabel: "Abrir Agenda",
  },
  {
    number: 3,
    title: "Confirmar pagos y reservas",
    routeLabel: ADMIN_TAB_PATHS.bookings,
    tab: "bookings",
    body: "Cuando alguien tribute y mande comprobante por Telegram, aprobás o cancelás acá. Cancelar o rechazar pide confirmación doble para evitar toques por error.",
    ctaLabel: "Ir a Reservas",
  },
  {
    number: 4,
    title: "Anotar pagos fuera del sistema",
    routeLabel: ADMIN_TAB_PATHS.clients,
    tab: "clients",
    body: "Si alguien te pagó directo, registralo en Clientes con cita o saldo, y generá enlaces de recuperación si perdió su acceso.",
    ctaLabel: "Ir a Clientes",
  },
  {
    number: 5,
    title: "Ajustar tu zona, integraciones y accesos",
    routeLabel: ADMIN_TAB_PATHS.setup,
    tab: "setup",
    body: "En Configuración cambiás tu zona habitual, revisás cada integración con su guía paso a paso (Throne, Telegram, Correo) y administrás quién puede entrar al panel.",
    ctaLabel: "Abrir Configuración",
  },
];

export function AdminTutorialPanel({ onNavigate }: AdminTutorialPanelProps) {
  return (
    <div className="mt-8 space-y-10">
      <header className="border-b hairline-gold pb-6">
        <div className="flex items-center gap-3 text-gold">
          <CrownMonogram className="h-8 w-8" />
          <p className="text-xs uppercase tracking-[0.2em]">Guía rápida de uso</p>
        </div>
        <h2 className="mt-3 font-display text-4xl font-medium text-ivory sm:text-5xl">
          Cómo usar tu panel sin vueltas
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mist">
          Pensado para manejar todo vos sola desde el celular o la compu. Cada paso te lleva directo
          a su sección.
        </p>
      </header>

      <ol className="divide-y divide-white/10">
        {TUTORIAL_STEPS.map((step) => (
          <li
            key={step.number}
            className="flex flex-wrap items-start justify-between gap-4 py-6"
          >
            <div className="min-w-[240px] flex-1 space-y-1.5">
              <p className="text-xs tabular-nums text-gold">
                Paso {step.number} · {step.routeLabel}
              </p>
              <h3 className="font-display text-2xl font-medium text-ivory sm:text-3xl">
                {step.title}
              </h3>
              <p className="max-w-2xl text-sm leading-relaxed text-ivory/90">{step.body}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(step.tab)}
              className="min-h-[44px] border hairline-gold px-4 text-sm font-medium text-gold hover:bg-elevated"
            >
              {step.ctaLabel}
            </button>
          </li>
        ))}
      </ol>

      <section className="border-l-2 border-gold bg-surface/60 px-6 py-5">
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Recordatorio</p>
        <h3 className="mt-1 font-display text-3xl text-ivory">
          Primero tributo en Throne, después Telegram con comprobante
        </h3>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ivory/90">
          El tributo inicial da acceso a que te tenga en cuenta. Vos decidís si hay sesión, cuánto
          dura y si pedís más tributos durante la atención.
        </p>
      </section>
    </div>
  );
}
