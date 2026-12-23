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
    title: "Entrar a tu panel",
    routeLabel: "/admin/",
    tab: "today",
    body: "Tocá «Continuar con Google» con tu cuenta autorizada. Si tenés un código de invitación, usá «Tengo un código de invitación».",
    ctaLabel: "Ir a Hoy",
  },
  {
    number: 2,
    title: "Configurar tus datos e integraciones",
    routeLabel: ADMIN_TAB_PATHS.setup,
    tab: "setup",
    body: "Editá tu ubicación, zona horaria y aviso público. También tenés cada variable de Cloudflare con su estado y el tutorial paso a paso para conectar Throne, Telegram, correo o dominio propio.",
    ctaLabel: "Abrir Configuración",
  },
  {
    number: 3,
    title: "Poner tus sesiones",
    routeLabel: ADMIN_TAB_PATHS.sessions,
    tab: "sessions",
    body: "Cargá el nombre, la duración si querés fijarla, el precio y el enlace exacto del artículo en Throne. Si no hay precio ni duración cerrada, dejalo como atención a acordar tras el tributo.",
    ctaLabel: "Ir a Sesiones y tributo",
  },
  {
    number: 4,
    title: "Liberar fechas",
    routeLabel: ADMIN_TAB_PATHS.agenda,
    tab: "agenda",
    body: "Tocá un día, elegí el horario, cuántas personas entran y la zona donde vas a estar ese día, y liberá la fecha. En la web solo aparece lo que vos liberes.",
    ctaLabel: "Abrir Agenda",
  },
  {
    number: 5,
    title: "Revisar reservas y pagos",
    routeLabel: ADMIN_TAB_PATHS.bookings,
    tab: "bookings",
    body: "Cuando alguien tribute y mande comprobante por Telegram, confirmá, cancelá o marcá completada o no presentada. Hasta que Throne automático esté probado, la confirmación final la hacés vos.",
    ctaLabel: "Ir a Reservas",
  },
  {
    number: 6,
    title: "Anotar a alguien que ya pagó fuera",
    routeLabel: ADMIN_TAB_PATHS.clients,
    tab: "clients",
    body: "Cargá el pago recibido fuera del sistema y elegí si le dejás una cita cerrada o saldo para que elija fecha después. También podés generarle un enlace de un solo uso para recuperar su cuenta.",
    ctaLabel: "Ir a Clientes",
  },
  {
    number: 7,
    title: "Cuidar tus accesos",
    routeLabel: ADMIN_TAB_PATHS.access,
    tab: "access",
    body: "Revisá qué cuentas pueden entrar al panel y revocá cualquier acceso que no quieras mantener. No compartas tu acceso.",
    ctaLabel: "Ir a Accesos",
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
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Paso 8 · Regla simple</p>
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
