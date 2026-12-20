import React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Términos y Condiciones | ${SITE_CONFIG.brandName}`,
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 text-ivory sm:px-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center text-xs uppercase tracking-[0.16em] text-gold hover:underline"
      >
        ← Volver al inicio
      </Link>

      <h1 className="mt-6 font-display text-4xl font-medium sm:text-5xl">
        Términos, Consentimiento y Aviso +18
      </h1>
      <p className="mt-3 text-xs uppercase tracking-[0.18em] text-gold">
        [COMPLETAR POR JULI / ASESOR LEGAL ANTES DE PRODUCCIÓN]
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-mist">
        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">1. Restricción de edad (+18)</h2>
          <p className="mt-2">
            El acceso a este sitio, la realización de tributos y la contratación de sesiones están
            estrictamente limitados a personas mayores de 18 años (o la mayoría de edad legal en su
            jurisdicción) que actúan por voluntad propia.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">2. Naturaleza de los tributos y precios</h2>
          <p className="mt-2">
            El tributo inicial oficial corresponde al artículo «In1tial» (30,85 €) a través de
            Throne. Cualquier conversión de moneda mostrada en la página es meramente orientativa;
            el importe efectivo cobrado es el indicado y procesado por Throne. [COMPLETAR POR JULI:
            aclarar explícitamente el carácter voluntario y no reembolsable de tributos/regalos en
            Throne.]
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">3. Reservas, expiración y no-show</h2>
          <p className="mt-2">
            Al elegir una franja en la agenda se bloquea un cupo por 15 minutos. Si no ingresa la
            confirmación verificada de Throne con el código único antes del vencimiento, el cupo se
            libera automáticamente. [COMPLETAR POR JULI: política de cancelación, tolerancia de
            retraso y reprogramación.]
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">4. Límites y derecho de admisión</h2>
          <p className="mt-2">
            [COMPLETAR POR JULI: límites estrictos de conducta, prohibición de grabación o
            redistribución de sesiones/customs y derecho de interrumpir la sesión sin reembolso
            ante incumplimiento de límites.]
          </p>
        </section>
      </div>
    </main>
  );
}
