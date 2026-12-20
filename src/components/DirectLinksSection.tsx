"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, AtSign, Crown, Send } from "lucide-react";
import { CHANNELS } from "@/data/site";
import {
  MASK_REVEAL_VARIANTS,
  STAGE_SPRING,
  VIEWPORT_ONCE,
} from "@/lib/motion";

const CHANNEL_ICONS = {
  throne: Crown,
  telegram: Send,
  twitter: AtSign,
} as const;

export function DirectLinksSection() {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <section
      id="enlaces"
      className="relative border-t hairline-subtle bg-void py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="max-w-2xl"
        >
          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0}
            className="text-xs font-medium uppercase tracking-[0.28em] text-gold"
          >
            Canales oficiales
          </motion.p>
          <motion.h2
            variants={MASK_REVEAL_VARIANTS}
            custom={0.08}
            className="mt-4 font-display text-4xl font-medium tracking-tight text-ivory sm:text-5xl lg:text-6xl"
          >
            Acceso directo
          </motion.h2>
          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0.14}
            className="mt-4 text-sm leading-relaxed text-mist sm:text-base"
          >
            Estos son mis únicos perfiles oficiales. Empezá siempre por Throne
            si esperás una respuesta mía.
          </motion.p>
        </motion.div>

        <div
          className="mt-12 divide-y divide-white/10 border-y hairline-gold"
          onMouseLeave={() => setHoveredId(null)}
        >
          {CHANNELS.map((channel) => {
            const Icon = CHANNEL_ICONS[channel.id];
            const isActive = hoveredId === channel.id;

            return (
              <a
                key={channel.id}
                href={channel.href}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setHoveredId(channel.id)}
                onFocus={() => setHoveredId(channel.id)}
                onBlur={() => setHoveredId(null)}
                className="group relative grid grid-cols-1 items-center gap-6 px-4 py-8 transition-colors duration-200 sm:px-7 md:grid-cols-12"
              >
                {isActive && (
                  <motion.span
                    layoutId="channel-row-highlight"
                    transition={STAGE_SPRING}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-surface/90"
                  />
                )}

                <div className="relative z-10 flex items-center gap-4 md:col-span-5">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center border transition-colors duration-200 ${
                      channel.primary
                        ? "border-crimson-bright bg-crimson text-white"
                        : "hairline-gold bg-surface text-gold group-hover:border-gold"
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                  </span>

                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-gold">
                      {channel.eyebrow}
                    </p>
                    <h3 className="mt-1 font-display text-3xl font-medium text-ivory sm:text-4xl">
                      {channel.name}
                    </h3>
                    <p className="mt-0.5 text-xs tracking-wide text-mist">
                      {channel.handle}
                    </p>
                  </div>
                </div>

                <p className="relative z-10 text-sm leading-relaxed text-mist md:col-span-4">
                  {channel.description}
                </p>

                <div className="relative z-10 flex items-center md:col-span-3 md:justify-end">
                  <span
                    className={`inline-flex min-h-[46px] items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] transition-colors duration-200 ${
                      channel.primary
                        ? "bg-crimson text-white group-hover:bg-[#dc1e63]"
                        : "border hairline-subtle text-ivory group-hover:border-gold group-hover:text-gold"
                    }`}
                  >
                    <span>{channel.ctaLabel}</span>
                    <ArrowUpRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
