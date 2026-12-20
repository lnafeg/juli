"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { MANIFESTO_COPY, MEDIA } from "@/data/site";
import {
  IMAGE_CURTAIN_VARIANTS,
  MASK_REVEAL_VARIANTS,
  VIEWPORT_ONCE,
} from "@/lib/motion";

export function ManifestoSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const leftPhotoY = useTransform(scrollYProgress, [0, 1], [24, -28]);
  const rightPhotoY = useTransform(scrollYProgress, [0, 1], [-14, 34]);

  return (
    <section
      id="manifiesto"
      ref={sectionRef}
      className="relative border-t hairline-subtle bg-surface/55 py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Cita editorial principal a ancho completo */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="max-w-4xl"
        >
          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0}
            className="text-xs font-medium uppercase tracking-[0.28em] text-gold"
          >
            {MANIFESTO_COPY.eyebrow}
          </motion.p>

          <motion.blockquote
            variants={MASK_REVEAL_VARIANTS}
            custom={0.08}
            className="mt-6 font-display text-4xl font-normal italic leading-[1.12] tracking-tight text-ivory sm:text-5xl lg:text-6xl"
          >
            “{MANIFESTO_COPY.quote}”
          </motion.blockquote>
        </motion.div>

        {/* Composición editorial asimétrica: díptico fotográfico + código de obediencia */}
        <div className="mt-16 grid grid-cols-1 items-start gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-14">
          {/* Díptico con paralaje suave opuesto */}
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:col-span-6">
            <motion.figure
              style={{ y: leftPhotoY }}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              variants={IMAGE_CURTAIN_VARIANTS}
              custom={0.05}
              className="aspect-[3/4] overflow-hidden border hairline-subtle bg-void"
            >
              <img
                src={MEDIA.obsidianBoots.src}
                alt={MEDIA.obsidianBoots.alt}
                width={MEDIA.obsidianBoots.width}
                height={MEDIA.obsidianBoots.height}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </motion.figure>

            <motion.figure
              style={{ y: rightPhotoY }}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_ONCE}
              variants={IMAGE_CURTAIN_VARIANTS}
              custom={0.18}
              className="mt-10 aspect-[3/4] overflow-hidden border hairline-gold bg-void sm:mt-16"
            >
              <img
                src={MEDIA.tributeWallet.src}
                alt={MEDIA.tributeWallet.alt}
                width={MEDIA.tributeWallet.width}
                height={MEDIA.tributeWallet.height}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </motion.figure>
          </div>

          {/* Narrativa en voseo + reglas claras */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_ONCE}
            className="flex flex-col justify-between lg:col-span-6 lg:pt-4"
          >
            <div className="space-y-5 text-base leading-relaxed text-mist sm:text-lg">
              {MANIFESTO_COPY.paragraphs.map((paragraph, idx) => (
                <motion.p
                  key={paragraph}
                  variants={MASK_REVEAL_VARIANTS}
                  custom={0.08 * idx}
                >
                  {paragraph}
                </motion.p>
              ))}
            </div>

            <div className="mt-12 border-t hairline-gold pt-8">
              <h2 className="text-xs font-semibold uppercase tracking-[0.24em] text-gold">
                Reglas de atención
              </h2>
              <ol className="mt-6 space-y-6">
                {MANIFESTO_COPY.pillars.map((pillar, index) => (
                  <motion.li
                    key={pillar.title}
                    variants={MASK_REVEAL_VARIANTS}
                    custom={0.1 + index * 0.08}
                    className="grid grid-cols-[2rem_1fr] items-baseline gap-4 border-b hairline-subtle pb-5 last:border-b-0 last:pb-0"
                  >
                    <span className="font-display text-2xl italic text-gold">
                      {index + 1}.
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-ivory">
                        {pillar.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-mist">
                        {pillar.detail}
                      </p>
                    </div>
                  </motion.li>
                ))}
              </ol>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
