"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { SITE_CONFIG } from "@/data/site";
import { EDITORIAL_EASE } from "@/lib/motion";
import { CrownMonogram } from "./CrownMonogram";

const SESSION_KEY = "goddess_juli_adult_entered";

interface EntranceRitualProps {
  onEntered: () => void;
}

export function EntranceRitual({ onEntered }: EntranceRitualProps) {
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);
  const enterButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") {
        setVisible(false);
        onEntered();
        return;
      }
    } catch {
      // Ignorar si sessionStorage no está disponible en modo privado estricto
    }

    enterButtonRef.current?.focus();
  }, [onEntered]);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  const handleEnter = () => {
    if (exiting) return;
    setExiting(true);
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Sin persistencia si el navegador bloquea storage
    }
    setVisible(false);
    onEntered();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adult-gate-heading"
          aria-describedby="adult-gate-desc"
          initial={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
          animate={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
          exit={{
            clipPath: "inset(0% 0% 100% 0%)",
            opacity: 0.96,
            transition: { duration: 0.65, ease: EDITORIAL_EASE },
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-void velvet-backdrop px-6"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: -24,
              transition: { duration: 0.32, ease: EDITORIAL_EASE },
            }}
            transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
            className="relative w-full max-w-lg border hairline-gold bg-surface/90 p-8 sm:p-12"
          >
            <div className="mb-8 flex items-center justify-between">
              <div className="flex items-center gap-3 text-gold">
                <CrownMonogram className="h-9 w-9" />
                <span className="text-xs font-medium uppercase tracking-[0.26em] text-gold">
                  Acceso Privado +18
                </span>
              </div>
              <ShieldAlert
                className="h-5 w-5 text-mist"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>

            <h2
              id="adult-gate-heading"
              className="font-display text-4xl font-medium tracking-tight text-ivory sm:text-5xl"
            >
              {SITE_CONFIG.brandName}
            </h2>

            <p
              id="adult-gate-desc"
              className="mt-4 text-sm leading-relaxed text-mist sm:text-base"
            >
              {SITE_CONFIG.adultNotice} Este sitio contiene temática findom,
              dominación femenina y tributos voluntarios entre adultos que
              consienten.
            </p>

            <p className="mt-3 text-xs uppercase tracking-[0.2em] text-gold/90">
              Si entrás, sabés perfectamente a quién venís a servir.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                ref={enterButtonRef}
                type="button"
                onClick={handleEnter}
                disabled={exiting}
                className="group inline-flex min-h-[48px] flex-1 items-center justify-center gap-2.5 bg-crimson px-6 py-3.5 text-sm font-semibold tracking-wide text-white transition-colors duration-200 hover:bg-[#dc1e63] disabled:opacity-70"
              >
                <span>Tengo +18 — Entrar</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>

              <a
                href="https://www.google.com"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center border hairline-subtle px-5 py-3.5 text-sm font-medium text-mist transition-colors duration-200 hover:border-ivory/35 hover:text-ivory"
              >
                Salir
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
