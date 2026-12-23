"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Maximize2, X } from "lucide-react";
import { GALLERY_ITEMS, type MediaAsset } from "@/data/site";
import { EDITORIAL_EASE } from "@/lib/motion";

export function PresenceGallery() {
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!selected) return;
    closeButtonRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      lastTriggerRef.current?.focus();
    };
  }, [selected]);

  return (
    <section
      id="galeria"
      className="relative scroll-mt-20 border-t hairline-subtle bg-surface/40 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h2 className="font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl">
            Galería
          </h2>
          <p className="max-w-sm text-sm text-mist">
            Fotos reales, sin stock ni repeticiones. Tocá cualquier imagen para
            verla completa.
          </p>
        </div>

        {/* 2 fotos únicas (tribute-wallet.jpg y leather-boots.jpg) con pie de alto contraste */}
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {GALLERY_ITEMS.map((item) => (
            <button
              key={item.src}
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setSelected(item);
              }}
              className="group flex flex-col overflow-hidden border hairline-subtle bg-void text-left transition-colors duration-200 hover:border-gold/65"
            >
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-void sm:h-[460px] sm:aspect-auto">
                <img
                  src={item.src}
                  alt={item.alt}
                  width={item.width}
                  height={item.height}
                  loading="lazy"
                  style={{ objectPosition: item.objectPosition }}
                  className="h-full w-full object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                />
              </div>

              {/* Pie sobre fondo sólido oscuro: contraste WCAG AA garantizado sobre cualquier foto */}
              <div className="flex w-full items-center justify-between gap-4 border-t hairline-subtle bg-void px-5 py-4">
                <span className="font-display text-xl text-ivory">
                  {item.caption}
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center border hairline-gold bg-surface text-gold transition-transform duration-200 group-hover:scale-105">
                  <Maximize2
                    className="h-4 w-4"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={selected.caption}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.2 } }}
            exit={{ opacity: 0, transition: { duration: 0.16 } }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-void/92 p-4 backdrop-blur-sm sm:p-8"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1, transition: { duration: 0.25, ease: EDITORIAL_EASE } }}
              exit={{ opacity: 0, scale: 0.97 }}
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
                  className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center border hairline-gold bg-void/90 text-ivory transition-colors duration-200 hover:bg-crimson hover:text-white"
                >
                  <X className="h-5 w-5" strokeWidth={1.7} />
                </button>
              </div>

              <div className="border-t hairline-subtle bg-void px-6 py-4">
                <p className="font-display text-2xl text-ivory">{selected.caption}</p>
                <p className="mt-1 text-xs leading-relaxed text-mist">{selected.alt}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
