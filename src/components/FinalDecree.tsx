"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { FINAL_DECREE_COPY, LINKS, SITE_CONFIG } from "@/data/site";
import { CrownMonogram } from "./CrownMonogram";

export function FinalDecree() {
  return (
    <>
      <section className="relative overflow-hidden border-t hairline-gold bg-surface velvet-backdrop py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
          <h2 className="font-display text-4xl font-medium leading-[1.06] tracking-tight text-ivory sm:text-5xl lg:text-6xl">
            {FINAL_DECREE_COPY.headline}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-mist sm:text-base">
            {FINAL_DECREE_COPY.supporting}
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              href={LINKS.throneInitial}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-[52px] items-center justify-center gap-2.5 bg-crimson px-8 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
            >
              <span>{FINAL_DECREE_COPY.ctaLabel}</span>
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </a>
            <a
              href="#reservas"
              className="inline-flex min-h-[52px] items-center justify-center border hairline-gold bg-void px-7 py-3.5 text-sm font-medium uppercase tracking-[0.12em] text-ivory transition-colors duration-200 hover:border-gold hover:bg-elevated"
            >
              Ver fechas
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t hairline-subtle bg-void py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-center gap-3 text-gold">
              <CrownMonogram className="h-7 w-7" />
              <div>
                <p className="font-display text-lg text-ivory">
                  {`${SITE_CONFIG.brandName} (${SITE_CONFIG.handle}) · `}
                  <span className="text-xs uppercase tracking-[0.18em] text-gold">
                    {SITE_CONFIG.signature}
                  </span>
                </p>
                <p className="text-xs text-mist">
                  {`+18 — ${SITE_CONFIG.adultNotice} Contenido para adultos que consienten.`}
                </p>
              </div>
            </div>

            <nav aria-label="Enlaces legales y de acceso" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-mist">
              <Link href="/privacidad/" className="inline-flex min-h-[44px] items-center hover:text-ivory">
                Privacidad
              </Link>
              <Link href="/terminos/" className="inline-flex min-h-[44px] items-center hover:text-ivory">
                Términos y aviso +18
              </Link>
              <Link href="/mi-acceso/" className="inline-flex min-h-[44px] items-center hover:text-ivory">
                Entrar / Mi cuenta
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </>
  );
}
