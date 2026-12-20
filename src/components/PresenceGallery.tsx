"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Maximize2, X } from "lucide-react";
import { GALLERY_ITEMS, LINKS, type MediaAsset } from "@/data/site";
import {
  EDITORIAL_EASE,
  IMAGE_CURTAIN_VARIANTS,
  MASK_REVEAL_VARIANTS,
  STAGE_SPRING,
  VIEWPORT_ONCE,
} from "@/lib/motion";

export function PresenceGallery() {
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!selected) return;

    closeButtonRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      lastTriggerRef.current?.focus();
    };
  }, [selected]);

  return (
    <section
      id="presencia"
      className="relative border-t hairline-subtle bg-surface/40 py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end"
        >
          <div>
            <motion.p
              variants={MASK_REVEAL_VARIANTS}
              custom={0}
              className="text-xs font-medium uppercase tracking-[0.28em] text-gold"
            >
              Presencia visual
            </motion.p>
            <motion.h2
              variants={MASK_REVEAL_VARIANTS}
              custom={0.08}
              className="mt-4 font-display text-4xl font-medium tracking-tight text-ivory sm:text-5xl"
            >
              Un adelanto de mi mundo
            </motion.h2>
          </div>

          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0.14}
            className="max-w-sm text-sm text-mist"
          >
            Lujo, actitud y dominio real. Tocá cualquier fotografía para verla
            en detalle.
          </motion.p>
        </motion.div>

        {/* Ritmo editorial asimétrico con alturas de fila alineadas */}
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-12 lg:gap-6">
          {GALLERY_ITEMS.map((item, idx) => {
            const spanClass =
              idx === 0 || idx === 3
                ? "lg:col-span-5"
                : idx === 1 || idx === 4
                  ? "lg:col-span-3"
                  : "lg:col-span-4";
            const heightClass =
              idx < 3
                ? "aspect-[3/4] lg:aspect-auto lg:h-[440px]"
                : "aspect-[3/4] lg:aspect-auto lg:h-[390px]";

            return (
              <motion.div
                key={item.src}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_ONCE}
                variants={IMAGE_CURTAIN_VARIANTS}
                custom={idx * 0.06}
                className={spanClass}
              >
                <motion.button
                  layoutId={`gallery-card-${item.src}`}
                  transition={STAGE_SPRING}
                  type="button"
                  onClick={(e) => {
                    lastTriggerRef.current = e.currentTarget;
                    setSelected(item);
                  }}
                  className={`group relative block w-full overflow-hidden border hairline-subtle bg-void text-left transition-colors duration-200 hover:border-gold/60 ${heightClass}`}
                >
                  <img
                    src={item.src}
                    alt={item.alt}
                    width={item.width}
                    height={item.height}
                    loading="lazy"
                    style={{ objectPosition: item.objectPosition }}
                    className="h-full w-full object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.04]"
                  />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void/95 via-void/45 via-35% to-transparent transition-opacity duration-300 group-hover:opacity-95"
                  />

                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 sm:p-5">
                    <span className="font-display text-xl text-ivory">
                      {item.caption}
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center border hairline-gold bg-void/75 text-gold transition-transform duration-200 group-hover:scale-105">
                      <Maximize2
                        className="h-4 w-4"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </motion.button>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Morphing Dialog: expansión continua desde la fotografía seleccionada */}
      <AnimatePresence>
        {selected && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={selected.caption}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.22 } }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-void/90 p-4 backdrop-blur-md sm:p-8"
          >
            <motion.div
              layoutId={`gallery-card-${selected.src}`}
              transition={{ duration: 0.36, ease: EDITORIAL_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden border hairline-gold bg-surface"
            >
              <div className="relative flex-1 overflow-hidden bg-void">
                <img
                  src={selected.src}
                  alt={selected.alt}
                  width={selected.width}
                  height={selected.height}
                  className="max-h-[72vh] w-full object-contain"
                />
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Cerrar vista ampliada"
                  className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center border hairline-gold bg-void/85 text-ivory transition-colors duration-200 hover:bg-crimson hover:text-white"
                >
                  <X className="h-5 w-5" strokeWidth={1.7} />
                </button>
              </div>

              <div className="flex flex-col items-start justify-between gap-4 border-t hairline-subtle px-6 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-2xl text-ivory">
                    {selected.caption}
                  </p>
                  <p className="text-xs text-mist">{selected.alt}</p>
                </div>

                <a
                  href={LINKS.throne}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 bg-crimson px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-white transition-colors duration-200 hover:bg-[#dc1e63]"
                >
                  <span>Tributar ahora</span>
                  <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} />
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
