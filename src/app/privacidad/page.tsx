import React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Política de Privacidad | ${SITE_CONFIG.brandName}`,
};

const SHOW_PLACEHOLDERS = process.env.NEXT_PUBLIC_SHOW_PLACEHOLDERS === "true";

// Marcadores legales pendientes (detectados por scripts/check-placeholders.mjs en build de producción)
const LEGAL_PENDING_OWNER =
  "[COMPLETAR POR JULI: nombre comercial / responsable legal, país de residencia (Argentina) y correo electrónico dedicado para consultas de privacidad.]";
const LEGAL_PENDING_RETENTION =
  "[COMPLETAR POR JULI: definir plazo exacto de retención técnica de logs de webhook/outbox, p. ej. 90 o 180 días.]";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 text-ivory sm:px-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center text-xs uppercase tracking-[0.16em] text-gold hover:underline"
      >
        ← Volver al inicio
      </Link>

      <h1 className="mt-6 font-display text-4xl font-medium sm:text-5xl">
        Política de Privacidad
      </h1>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-mist">
        {SHOW_PLACEHOLDERS && (
          <section className="border hairline-gold bg-surface p-6">
            <h2 className="text-base font-semibold text-ivory">1. Responsable y contacto</h2>
            <p className="mt-2">{LEGAL_PENDING_OWNER}</p>
          </section>
        )}

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">Datos mínimos recolectados</h2>
          <p className="mt-2">
            Este sitio no solicita ni almacena datos de tarjetas, cuentas bancarias ni documentos
            de identidad. Los pagos son procesados íntegramente por Throne. Si decidís crear una
            cuenta (de forma opcional antes de reservar o después de confirmar una cita), solo se
            guardan tu alias, email opcional, usuario de Telegram, zona horaria y notas de límites.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">Seguridad y confidencialidad de agenda</h2>
          <p className="mt-2">
            Los códigos de reserva, enlaces mágicos, enlaces de reclamación y tokens de sesión se
            almacenan únicamente como hashes criptográficos (SHA-256). El calendario público nunca
            expone identidades ni datos de otras personas que hayan reservado una franja.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">Borrado de cuenta y retención técnica</h2>
          <p className="mt-2">
            Podés eliminar tu cuenta, tus passkeys, tus sesiones activas y todos tus datos personales
            de perfil (alias, email, Telegram y notas de límites) de forma inmediata desde{" "}
            <Link href="/mi-acceso/" className="text-gold underline">
              Mi cuenta
            </Link>
            . Los registros técnicos mínimos de eventos de webhook de Throne y auditoría de
            notificaciones (desvinculados de tu perfil y sin datos personales de tu cuenta) pueden
            conservarse durante un plazo acotado para prevención de fraude, idempotencia y resolución
            de disputas.{SHOW_PLACEHOLDERS ? ` ${LEGAL_PENDING_RETENTION}` : ""}
          </p>
        </section>
      </div>
    </main>
  );
}
