"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Crown, Film, MapPin, Video } from "lucide-react";
import { SERVICES } from "@/data/site";
import {
  EDITORIAL_EASE,
  PANEL_TRANSITION,
  STAGE_SPRING,
} from "@/lib/motion";

const SHOW_PLACEHOLDERS = process.env.NEXT_PUBLIC_SHOW_PLACEHOLDERS === "true";

const SERVICE_ICONS: Record<
  string,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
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
      className="relative scroll-mt-20 border-t hairline-subtle bg-void py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-4 border-b hairline-subtle pb-8 lg:flex-row lg:items-end">
          <div>
            <h2 className="font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl">
              Qué ofrezco y cómo se coordina
            </h2>
          </div>

          <p className="max-w-md text-sm leading-relaxed text-mist sm:text-base">
            Elegí una modalidad para ver sus requisitos concretos. Ningún botón te
            manda a un lugar distinto de lo que dice.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:mt-12 lg:grid-cols-12 lg:gap-10">
          <div
            role="tablist"
            aria-label="Modalidades disponibles"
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
                  className={`relative flex min-h-[72px] w-full items-start gap-4 border px-5 py-4 text-left transition-colors duration-200 ${
                    isSelected
                      ? "border-gold/55 text-ivory"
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

                  <span className="relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border hairline-gold bg-void/80 text-gold">
                    <Icon className="h-4 w-4" strokeWidth={1.6} />
                  </span>

                  <span className="relative z-10 flex flex-1 flex-col">
                    <span className="font-display text-2xl font-medium leading-tight">
                      {service.title}
                    </span>
                    <span className="mt-1 text-xs uppercase tracking-[0.16em] text-gold">
                      {service.tag}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.article
                key={current.id}
                id={`panel-${current.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${current.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: PANEL_TRANSITION }}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.18, ease: EDITORIAL_EASE } }}
                className="grid grid-cols-1 overflow-hidden border hairline-gold bg-surface sm:grid-cols-12"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden bg-void sm:col-span-5 sm:aspect-auto sm:min-h-[400px]">
                  <img
                    src={current.image.src}
                    alt={current.image.alt}
                    width={current.image.width}
                    height={current.image.height}
                    style={{ objectPosition: current.image.objectPosition }}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-col justify-between p-6 sm:col-span-7 sm:p-8">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.18em] text-gold">
                      {current.tag}
                    </p>
                    <h3 className="mt-2 font-display text-3xl font-medium leading-tight text-ivory">
                      {current.title}
                    </h3>
                    <p className="mt-4 text-sm leading-relaxed text-mist sm:text-base">
                      {current.description}
                    </p>

                    {current.operationalDetails.filter(
                      (detail) => SHOW_PLACEHOLDERS || !detail.isPlaceholder
                    ).length > 0 && (
                      <dl className="mt-6 space-y-3 border-t hairline-subtle pt-4">
                        {current.operationalDetails
                          .filter((detail) => SHOW_PLACEHOLDERS || !detail.isPlaceholder)
                          .map((detail) => (
                            <div key={detail.label}>
                              <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">
                                {detail.label}
                              </dt>
                              <dd className="mt-1 text-sm leading-relaxed text-ivory/90">
                                {detail.value}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    )}
                  </div>

                  <div className="mt-7">
                    {current.ctaExternal ? (
                      <a
                        href={current.ctaHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2 bg-crimson px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-200 hover:bg-[#dc1e63] sm:w-auto"
                      >
                        <span>{current.ctaLabel}</span>
                        <ArrowUpRight
                          className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                      </a>
                    ) : (
                      <a
                        href={current.ctaHref}
                        className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2 border hairline-gold bg-void px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-ivory transition-colors duration-200 hover:border-gold hover:bg-elevated sm:w-auto"
                      >
                        <span>{current.ctaLabel}</span>
                        <ArrowRight
                          className="h-4 w-4 text-gold transition-transform duration-200 group-hover:translate-x-0.5"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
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
