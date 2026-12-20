"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, Crown, Send } from "lucide-react";
import { HERO_COPY, LINKS, MEDIA, SITE_CONFIG } from "@/data/site";
import { EDITORIAL_EASE } from "@/lib/motion";

interface HeroStageProps {
  ready: boolean;
}

export function HeroStage({ ready }: HeroStageProps) {
  const stageRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });

  // Paralaje sutil en GPU (solo transform Y) para profundidad de planos
  const mainFrameY = useTransform(scrollYProgress, [0, 1], [0, -42]);
  const insetFrameY = useTransform(scrollYProgress, [0, 1], [0, -86]);

  const animateState = ready ? "visible" : "hidden";

  return (
    <section
      id="inicio"
      ref={stageRef}
      className="relative overflow-hidden velvet-backdrop pb-20 pt-28 sm:pb-28 sm:pt-32 lg:min-h-[92vh] lg:pt-36"
    >
      {/* Líneas arquitectónicas sutiles de escenario editorial */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px bg-white/[0.05] lg:block"
      />

      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:px-12">
        {/* Columna Narrativa — Secuencia (2) Titular y valor → (3) CTA principal */}
        <div className="order-2 flex flex-col items-start lg:order-1 lg:col-span-6 lg:pr-6">
          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 12 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.45, delay: 0.22, ease: EDITORIAL_EASE },
              },
            }}
            className="inline-flex items-center gap-2.5 border-b hairline-gold pb-2 text-xs font-medium uppercase tracking-[0.26em] text-gold"
          >
            <Crown className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            <span>{HERO_COPY.eyebrow}</span>
          </motion.div>

          <motion.h1
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 28, clipPath: "inset(0 0 24% 0)" },
              visible: {
                opacity: 1,
                y: 0,
                clipPath: "inset(0 0 0% 0)",
                transition: { duration: 0.62, delay: 0.3, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-6 font-display text-6xl font-medium leading-[0.94] tracking-tight text-ivory sm:text-7xl lg:text-[5.5rem]"
          >
            {HERO_COPY.title}
          </motion.h1>

          <motion.p
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 18 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.52, delay: 0.42, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-6 max-w-lg text-lg font-normal leading-relaxed text-ivory/90 sm:text-xl"
          >
            {HERO_COPY.subtitle}
          </motion.p>

          <motion.p
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 14 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.46, delay: 0.5, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-3 text-sm tracking-wide text-mist"
          >
            {HERO_COPY.protocol}
          </motion.p>

          {/* Paso (3) Coreografía de foco: CTA primario dominante + secundario discreto */}
          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0, y: 18 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.48, delay: 0.58, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-10 flex w-full flex-col gap-3.5 sm:w-auto sm:flex-row sm:items-center"
          >
            <a
              href={LINKS.throne}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative inline-flex min-h-[54px] items-center justify-center gap-3 overflow-hidden bg-crimson px-8 py-4 text-sm font-semibold uppercase tracking-[0.16em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
            >
              <span className="relative z-10">{HERO_COPY.primaryCta}</span>
              <ArrowUpRight
                className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </a>

            <a
              href={LINKS.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-[54px] items-center justify-center gap-2.5 border hairline-gold bg-surface/60 px-7 py-4 text-sm font-medium uppercase tracking-[0.14em] text-ivory transition-colors duration-200 hover:border-gold hover:bg-elevated"
            >
              <Send
                className="h-4 w-4 text-gold transition-transform duration-200 group-hover:translate-x-0.5"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <span>{HERO_COPY.secondaryCta}</span>
            </a>
          </motion.div>

          <motion.div
            initial="hidden"
            animate={animateState}
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { duration: 0.5, delay: 0.72, ease: EDITORIAL_EASE },
              },
            }}
            className="mt-12 flex items-center gap-4 text-xs uppercase tracking-[0.22em] text-mist"
          >
            <span>{SITE_CONFIG.handle}</span>
            <span aria-hidden="true" className="h-px w-8 bg-gold/40" />
            <span>{SITE_CONFIG.location}</span>
          </motion.div>
        </div>

        {/* Columna Visual — Paso (1) Ancla visual / escenario con doble plano parallax */}
        <div className="order-1 relative lg:order-2 lg:col-span-6">
          <div className="relative mx-auto max-w-md lg:ml-auto lg:mr-0 lg:max-w-[460px]">
            <motion.figure
              style={{ y: mainFrameY }}
              initial="hidden"
              animate={animateState}
              variants={{
                hidden: {
                  opacity: 0.15,
                  scale: 1.05,
                  clipPath: "inset(10% 0% 10% 0%)",
                },
                visible: {
                  opacity: 1,
                  scale: 1,
                  clipPath: "inset(0% 0% 0% 0%)",
                  transition: { duration: 0.72, delay: 0.08, ease: EDITORIAL_EASE },
                },
              }}
              className="relative aspect-[3/4] w-full overflow-hidden border hairline-subtle bg-surface"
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
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void/70 via-transparent to-void/15"
              />
            </motion.figure>

            {/* Plano secundario flotante: stilettos rojos en terciopelo */}
            <motion.figure
              style={{ y: insetFrameY }}
              initial="hidden"
              animate={animateState}
              variants={{
                hidden: {
                  opacity: 0,
                  y: 28,
                  clipPath: "inset(12% 0% 0% 0%)",
                },
                visible: {
                  opacity: 1,
                  y: 0,
                  clipPath: "inset(0% 0% 0% 0%)",
                  transition: { duration: 0.68, delay: 0.36, ease: EDITORIAL_EASE },
                },
              }}
              className="absolute -bottom-8 -left-4 hidden w-44 overflow-hidden border hairline-gold bg-surface shadow-2xl sm:block md:-left-12 md:w-52"
            >
              <div className="aspect-[3/4] w-full overflow-hidden">
                <img
                  src={MEDIA.heroHeels.src}
                  alt={MEDIA.heroHeels.alt}
                  width={MEDIA.heroHeels.width}
                  height={MEDIA.heroHeels.height}
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="border-t hairline-subtle bg-void/90 px-3 py-2 text-[11px] uppercase tracking-[0.2em] text-gold">
                {MEDIA.heroHeels.caption}
              </figcaption>
            </motion.figure>
          </div>
        </div>
      </div>
    </section>
  );
}
