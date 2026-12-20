"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Calendar, Crown } from "lucide-react";
import { HERO_COPY, LINKS, MEDIA, SITE_CONFIG } from "@/data/site";
import {
  SUPPORTED_DISPLAY_CURRENCIES,
  useTributeCurrency,
} from "@/lib/currency-client";
import { EDITORIAL_EASE } from "@/lib/motion";

interface HeroStageProps {
  ready: boolean;
}

export function HeroStage({ ready }: HeroStageProps) {
  const animateState = ready ? "visible" : "hidden";
  const { officialEur, currency, setCurrency, estimate } = useTributeCurrency(
    SITE_CONFIG.initialTributeEur
  );

  return (
    <section
      id="inicio"
      className="relative overflow-hidden velvet-backdrop pb-14 pt-24 sm:pb-20 sm:pt-28 lg:pb-24 lg:pt-32"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:px-12">
        {/* Columna narrativa */}
        <div className="order-2 flex flex-col items-start lg:order-1 lg:col-span-6">
          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 10 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.25, delay: 0.02, ease: EDITORIAL_EASE },
              },
            }}
            className="inline-flex items-center gap-2 border-b hairline-gold pb-1.5 text-xs font-medium uppercase tracking-[0.22em] text-gold"
          >
            <Crown className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>{HERO_COPY.locationTag}</span>
          </motion.div>

          <motion.h1
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 18 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.28, delay: 0.05, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-5 font-display text-5xl font-medium leading-[0.96] tracking-tight text-ivory sm:text-7xl lg:text-[5.25rem]"
          >
            {HERO_COPY.title}
          </motion.h1>

          <motion.p
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 14 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.28, delay: 0.08, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-5 max-w-lg text-lg font-medium leading-snug text-ivory sm:text-xl"
          >
            {HERO_COPY.subtitle}
          </motion.p>

          <motion.p
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 12 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.28, delay: 0.1, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-3 max-w-xl text-sm leading-relaxed text-mist sm:text-base"
          >
            {HERO_COPY.protocol}
          </motion.p>

          {/* Bloque transparente de tributo inicial: 30 € oficial + conversión orientativa */}
          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 12 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.28, delay: 0.12, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-6 w-full max-w-xl border hairline-gold bg-surface/90 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-gold">
                  Tributo inicial oficial — {SITE_CONFIG.initialTributeItemName}
                </p>
                <p className="mt-1 flex flex-wrap items-baseline gap-2.5 text-ivory">
                  <span className="font-display text-3xl font-semibold tabular-nums">
                    {SITE_CONFIG.initialTributeLabel}
                  </span>
                  {estimate && (
                    <span className="text-sm font-medium text-mist tabular-nums">
                      (aprox. {estimate})
                    </span>
                  )}
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-mist">
                <span>Ver aprox. en:</span>
                <select
                  aria-label="Seleccionar moneda orientativa"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="min-h-[38px] border hairline-subtle bg-void px-2.5 py-1 text-xs font-medium text-ivory"
                >
                  {SUPPORTED_DISPLAY_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-mist">
              {estimate ? (
                <>
                  Conversión orientativa según tu moneda elegida. El importe oficial del artículo{" "}
                  <strong className="text-ivory">{SITE_CONFIG.initialTributeItemName}</strong> es{" "}
                  <strong className="text-ivory">{SITE_CONFIG.initialTributeLabel}</strong> y el
                  cobro efectivo es el procesado por Throne.
                </>
              ) : (
                <>
                  Importe oficial del artículo{" "}
                  <strong className="text-ivory">{SITE_CONFIG.initialTributeItemName}</strong>:{" "}
                  <strong className="text-ivory">{SITE_CONFIG.initialTributeLabel}</strong>{" "}
                  (cobrado vía Throne). Cambiá la moneda para ver un aproximado referencial.
                </>
              )}
            </p>
          </motion.div>

          {/* CTAs honestos: 1 solo CTA a Throne + ancla real a la agenda (SIN Telegram directo) */}
          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 14 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.28, delay: 0.14, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center"
          >
            <a
              href={LINKS.throneInitial}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-[52px] items-center justify-center gap-2.5 bg-crimson px-7 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
            >
              <span>{HERO_COPY.primaryCta}</span>
              <ArrowUpRight
                className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </a>

            <a
              href="#reservas"
              className="inline-flex min-h-[52px] items-center justify-center gap-2.5 border hairline-gold bg-surface/70 px-6 py-3.5 text-sm font-medium uppercase tracking-[0.12em] text-ivory transition-colors duration-200 hover:border-gold hover:bg-elevated"
            >
              <Calendar className="h-4 w-4 text-gold" strokeWidth={1.7} aria-hidden="true" />
              <span>{HERO_COPY.secondaryCta}</span>
            </a>
          </motion.div>

          <p className="mt-4 text-xs leading-relaxed text-mist">
            Telegram ({SITE_CONFIG.telegramHandle}) se habilita únicamente después
            del tributo inicial con comprobante.
          </p>
        </div>

        {/* Columna visual: 1 sola foto única (portrait-wine.jpg), sin tarjeta repetida */}
        <div className="order-1 lg:order-2 lg:col-span-6">
          <motion.figure
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0.2, scale: 1.03 },
              visible: {
                opacity: 1,
                scale: 1,
                transition: { duration: 0.6, delay: 0.08, ease: EDITORIAL_EASE },
              },
            }}
            className="relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden border hairline-subtle bg-surface lg:ml-auto lg:mr-0 lg:max-w-[440px]"
          >
            <img
              src={MEDIA.heroPortrait.src}
              alt={MEDIA.heroPortrait.alt}
              width={MEDIA.heroPortrait.width}
              height={MEDIA.heroPortrait.height}
              fetchPriority="high"
              style={{ objectPosition: MEDIA.heroPortrait.objectPosition }}
              className="h-full w-full object-cover"
            />
          </motion.figure>
        </div>
      </div>
    </section>
  );
}
