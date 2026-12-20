"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { FINAL_DECREE_COPY, LINKS, SITE_CONFIG } from "@/data/site";
import { MASK_REVEAL_VARIANTS, VIEWPORT_ONCE } from "@/lib/motion";
import { CrownMonogram } from "./CrownMonogram";

interface FinalDecreeProps {
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
}

export function FinalDecree({
  reducedMotion,
  onToggleReducedMotion,
}: FinalDecreeProps) {
  return (
    <>
      <section className="relative overflow-hidden border-t hairline-gold bg-surface velvet-backdrop py-28 sm:py-36">
        <div className="mx-auto max-w-5xl px-5 text-center sm:px-8">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="flex flex-col items-center"
          >
            <motion.p
              variants={MASK_REVEAL_VARIANTS}
              custom={0}
              className="text-xs font-medium uppercase tracking-[0.28em] text-gold"
            >
              {FINAL_DECREE_COPY.eyebrow}
            </motion.p>

            <motion.h2
              variants={MASK_REVEAL_VARIANTS}
              custom={0.08}
              className="mt-6 font-display text-5xl font-medium leading-[1.03] tracking-tight text-ivory sm:text-6xl lg:text-7xl"
            >
              {FINAL_DECREE_COPY.headline}
            </motion.h2>

            <motion.p
              variants={MASK_REVEAL_VARIANTS}
              custom={0.16}
              className="mt-6 max-w-xl text-sm leading-relaxed text-mist sm:text-base"
            >
              {FINAL_DECREE_COPY.supporting}
            </motion.p>

            <motion.div
              variants={MASK_REVEAL_VARIANTS}
              custom={0.24}
              className="mt-10"
            >
              <a
                href={LINKS.throne}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[56px] items-center justify-center gap-3 bg-crimson px-9 py-4 text-sm font-semibold uppercase tracking-[0.16em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
              >
                <span>{FINAL_DECREE_COPY.ctaLabel}</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </a>
            </motion.div>

            <motion.p
              variants={MASK_REVEAL_VARIANTS}
              custom={0.32}
              className="mt-7 text-xs uppercase tracking-[0.24em] text-mist"
            >
              {FINAL_DECREE_COPY.footnote}
            </motion.p>
          </motion.div>
        </div>
      </section>

      <footer className="border-t hairline-subtle bg-void py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center lg:px-12">
          <div className="flex items-center gap-3 text-gold">
            <CrownMonogram className="h-7 w-7" />
            <div>
              <p className="font-display text-lg text-ivory">
                {SITE_CONFIG.brandName} ({SITE_CONFIG.handle})
              </p>
              <p className="text-xs text-mist">
                +18 — {SITE_CONFIG.adultNotice}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-mist">
            <a
              href={LINKS.throne}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-ivory"
            >
              Throne
            </a>
            <a
              href={LINKS.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-ivory"
            >
              Telegram
            </a>
            <a
              href={LINKS.twitter}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center hover:text-ivory"
            >
              X
            </a>

            <button
              type="button"
              onClick={onToggleReducedMotion}
              aria-pressed={reducedMotion}
              className="inline-flex min-h-[44px] items-center gap-2 border hairline-subtle px-3.5 py-2 text-xs text-mist transition-colors duration-200 hover:border-gold hover:text-ivory"
            >
              <Sparkles className="h-3.5 w-3.5 text-gold" strokeWidth={1.6} aria-hidden="true" />
              <span>
                {reducedMotion ? "Activar animaciones" : "Reducir animaciones"}
              </span>
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
