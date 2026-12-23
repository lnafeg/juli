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

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-mist">
        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">1. Restricción de edad (+18)</h2>
          <p className="mt-2">
            El acceso a este sitio, la realización de tributos y la coordinación de sesiones están
            estrictamente limitados a personas mayores de 18 años (o la mayoría de edad legal en su
            jurisdicción) que actúan por voluntad propia.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">2. Tributo inicial y conversión aproximada</h2>
          <p className="mt-2">
            El tributo inicial corresponde al artículo «In1tial» (30,85 €) en Throne. Cualquier
            conversión de moneda que ves en la página es aprox.; el importe efectivo cobrado es el
            que indica y procesa Throne.
          </p>
        </section>

        <section className="border hairline-subtle bg-surface p-6">
          <h2 className="text-base font-semibold text-ivory">3. Reservas, vencimiento y cuenta opcional</h2>
          <p className="mt-2">
            Al elegir una franja en la agenda se bloquea un cupo por 15 minutos. Si no se confirma
            el pago con el código antes del vencimiento, el cupo se libera solo. Crear una cuenta
            opcional antes de reservar no te da acceso a mí ni prioridad hasta confirmar un pago.
            Los detalles se acuerdan en privado después de tributar.
          </p>
        </section>
      </div>
    </main>
  );
}
