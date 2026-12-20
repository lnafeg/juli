import React from "react";
import Link from "next/link";

export const metadata = {
  title: "Salida segura | Acceso restringido +18",
  robots: { index: false, follow: false },
};

export default function ExitPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-void px-6 py-16 text-ivory">
      <div className="w-full max-w-md border hairline-subtle bg-surface p-8 text-center">
        <h1 className="font-display text-3xl font-medium text-ivory">
          Saliste del sitio
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-mist">
          Este contenido está restringido a personas mayores de 18 años. Podés
          cerrar esta pestaña de forma segura.
        </p>
        <div className="mt-8">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center border hairline-subtle px-5 py-2.5 text-xs uppercase tracking-[0.14em] text-mist transition-colors hover:border-ivory/40 hover:text-ivory"
          >
            Volver a la pantalla de acceso
          </Link>
        </div>
      </div>
    </main>
  );
}
