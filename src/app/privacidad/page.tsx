import React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Política de Privacidad | ${SITE_CONFIG.brandName}`,
};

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
            Los códigos de reserva, enlaces de reclamación y tokens de sesión se almacenan
            únicamente como hashes criptográficos (SHA-256). Por ahora tu cuenta se crea y se
            entra con huella / Face ID en tu dispositivo, sin acceso por correo. El calendario
            público nunca expone identidades ni datos de otras personas que hayan reservado una
            franja.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">Borrado de cuenta y retención técnica</h2>
          <p className="mt-2">
            Podés eliminar tu cuenta, tus accesos con huella / Face ID, tus sesiones activas y todos tus datos personales
            de perfil (alias, email, Telegram y notas de límites) de forma inmediata desde{" "}
            <Link href="/mi-acceso/" className="text-gold underline">
              Mi cuenta
            </Link>
            . Los registros técnicos mínimos de eventos de webhook de Throne y auditoría de
            notificaciones (desvinculados de tu perfil y sin datos personales de tu cuenta) pueden
            conservarse temporalmente para prevención de fraude, idempotencia y resolución de
            disputas.
          </p>
        </section>
      </div>
    </main>
  );
}
