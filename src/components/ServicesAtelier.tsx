"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Crown, Film, MapPin, Send, Video } from "lucide-react";
import { SERVICES } from "@/data/site";
import {
  EDITORIAL_EASE,
  MASK_REVEAL_VARIANTS,
  PANEL_TRANSITION,
  STAGE_SPRING,
  VIEWPORT_ONCE,
} from "@/lib/motion";

const SERVICE_ICONS: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  tributos: Crown,
  videollamadas: Video,
  customs: Film,
  presenciales: MapPin,
};

export function ServicesAtelier() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = SERVICES[activeIndex];

  const handleKeyDown = (event: React.KeyboardEvent, idx: number) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((idx + 1) % SERVICES.length);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((idx - 1 + SERVICES.length) % SERVICES.length);
    }
  };

  return (
    <section
      id="servicios"
      className="relative border-t hairline-subtle bg-void py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="flex flex-col justify-between gap-6 border-b hairline-subtle pb-10 lg:flex-row lg:items-end"
        >
          <div>
            <motion.p
              variants={MASK_REVEAL_VARIANTS}
              custom={0}
              className="text-xs font-medium uppercase tracking-[0.28em] text-gold"
            >
              Servicios y protocolos
            </motion.p>
            <motion.h2
              variants={MASK_REVEAL_VARIANTS}
              custom={0.08}
              className="mt-4 font-display text-4xl font-medium tracking-tight text-ivory sm:text-5xl lg:text-6xl"
            >
              Cómo podés servirme
            </motion.h2>
          </div>

          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0.14}
            className="max-w-md text-sm leading-relaxed text-mist sm:text-base"
          >
            Sin listas públicas de precios ni regateos. Elegí cómo querés
            someterte, tributá primero y coordinamos todo en privado.
          </motion.p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-12">
          {/* Selector interactivo con indicador activo compartido (Animated Background) */}
          <div
            role="tablist"
            aria-label="Formas de servir a Goddess Juli"
            className="flex flex-col gap-2 lg:col-span-5"
          >
            {SERVICES.map((service, idx) => {
              const isSelected = idx === activeIndex;
              const Icon = SERVICE_ICONS[service.id] ?? Crown;

              return (
                <button
                  key={service.id}
                  id={`tab-${service.id}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`panel-${service.id}`}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`relative flex min-h-[76px] w-full items-start gap-4 border px-5 py-5 text-left transition-colors duration-200 ${
                    isSelected
                      ? "border-gold/50 text-ivory"
                      : "hairline-subtle text-mist hover:border-ivory/25 hover:text-ivory"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="service-active-surface"
                      transition={STAGE_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 bg-elevated/90"
                    />
                  )}
                  {isSelected && (
                    <motion.span
                      layoutId="service-active-bar"
                      transition={STAGE_SPRING}
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-[3px] bg-crimson-bright"
                    />
                  )}

                  <span className="relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border hairline-gold bg-void/70 text-gold">
                    <Icon className="h-4 w-4" strokeWidth={1.6} />
                  </span>

                  <span className="relative z-10 flex flex-1 flex-col">
                    <span className="font-display text-2xl font-medium leading-tight">
                      {service.title}
                    </span>
                    <span className="mt-1 text-xs uppercase tracking-[0.2em] text-gold/85">
                      {service.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Escenario de detalle continuo (AnimatePresence + clip-path) */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.article
                key={current.id}
                id={`panel-${current.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${current.id}`}
                initial={{
                  opacity: 0,
                  y: 14,
                  clipPath: "inset(0 0 6% 0)",
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  clipPath: "inset(0 0 0% 0)",
                  transition: PANEL_TRANSITION,
                }}
                exit={{
                  opacity: 0,
                  y: -10,
                  transition: { duration: 0.2, ease: EDITORIAL_EASE },
                }}
                className="grid grid-cols-1 overflow-hidden border hairline-gold bg-surface sm:grid-cols-12"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden bg-void sm:col-span-5 sm:aspect-auto sm:min-h-[420px]">
                  <img
                    src={current.image.src}
                    alt={current.image.alt}
                    width={current.image.width}
                    height={current.image.height}
                    style={{ objectPosition: current.image.objectPosition }}
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void/75 via-transparent to-transparent"
                  />
                </div>

                <div className="flex flex-col justify-between p-6 sm:col-span-7 sm:p-9">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.24em] text-gold">
                      {current.subtitle}
                    </p>
                    <h3 className="mt-3 font-display text-3xl font-medium leading-tight text-ivory sm:text-4xl">
                      {current.title}
                    </h3>
                    <p className="mt-5 text-sm leading-relaxed text-mist sm:text-base">
                      {current.description}
                    </p>

                    <div className="mt-6 border-l-2 border-crimson-bright bg-void/65 px-4 py-3.5 text-sm text-ivory/90">
                      {current.protocol}
                    </div>
                  </div>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                    <a
                      href={current.ctaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex min-h-[48px] items-center justify-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
                    >
                      <span>{current.ctaLabel}</span>
                      <ArrowUpRight
                        className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    </a>

                    {current.secondaryHref !== current.ctaHref && (
                      <a
                        href={current.secondaryHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 border hairline-subtle px-5 py-3 text-xs font-medium uppercase tracking-[0.14em] text-ivory transition-colors duration-200 hover:border-gold hover:text-gold"
                      >
                        <Send
                          className="h-3.5 w-3.5"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <span>{current.secondaryLabel}</span>
                      </a>
                    )}
                  </div>
                </div>
              </motion.article>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
