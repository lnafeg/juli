"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { LINKS, SITE_CONFIG } from "@/data/site";

export function BookingEmptyState() {
  return (
    <div className="mt-8 border hairline-gold bg-void p-6 sm:p-8">
      <h3 className="font-display text-2xl text-ivory">
        Sin franjas abiertas en este momento
      </h3>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist">
        Juli anuncia cada nueva apertura de agenda en X ({SITE_CONFIG.handle}). Mientras tanto,
        podés empezar con el tributo inicial oficial{" "}
        <strong className="text-ivory">
          {SITE_CONFIG.initialTributeItemName} ({SITE_CONFIG.initialTributeLabel})
        </strong>{" "}
        para habilitarte el contacto por Telegram con comprobante.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <a
          href={LINKS.throneInitial}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[46px] items-center gap-2 bg-crimson px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#dc1e63]"
        >
          <span>
            Enviar {SITE_CONFIG.initialTributeItemName} ({SITE_CONFIG.initialTributeLabel})
          </span>
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </a>
        <a
          href={LINKS.twitter}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[46px] items-center gap-2 border hairline-gold px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-ivory hover:bg-elevated"
        >
          <span>Ver avisos de apertura en X</span>
          <ArrowUpRight className="h-4 w-4 text-gold" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
