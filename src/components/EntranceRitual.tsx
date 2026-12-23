"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { SITE_CONFIG } from "@/data/site";
import { EDITORIAL_EASE } from "@/lib/motion";
import { CrownMonogram } from "./CrownMonogram";

export const ADULT_GATE_STORAGE_KEY = "goddess_juli_adult_entered_v1";

interface EntranceRitualProps {
  onEntered: () => void;
}

export function EntranceRitual({ onEntered }: EntranceRitualProps) {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const enterButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let accepted = false;
    try {
      accepted = window.localStorage.getItem(ADULT_GATE_STORAGE_KEY) === "1";
    } catch {
      accepted = false;
    }

    if (accepted) {
      setVisible(false);
      onEntered();
      return;
    }

    setVisible(true);
  }, [onEntered]);

  useEffect(() => {
    if (visible) {
      enterButtonRef.current?.focus();
    }
  }, [visible]);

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
      window.localStorage.setItem(ADULT_GATE_STORAGE_KEY, "1");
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
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: EDITORIAL_EASE } }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-void velvet-backdrop px-5"
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.25, ease: EDITORIAL_EASE } }}
            transition={{ duration: 0.38, ease: EDITORIAL_EASE }}
            className="relative w-full max-w-lg border hairline-gold bg-surface p-7 sm:p-10"
          >
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-3 text-gold">
                <CrownMonogram className="h-8 w-8" />
                <span className="text-xs font-medium uppercase tracking-[0.22em] text-gold">
                  Acceso +18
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
              {SITE_CONFIG.adultNotice} Contenido de findom, sesiones adultas y
              tributos voluntarios entre personas mayores de edad que consienten.
            </p>

            <p className="mt-3 text-xs leading-relaxed text-ivory/85">
              Al entrar confirmás que tenés al menos 18 años y aceptás ver este
              contenido. Tu elección queda guardada en este navegador.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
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

              <Link
                href="/salida/"
                className="inline-flex min-h-[48px] items-center justify-center border hairline-subtle px-5 py-3.5 text-sm font-medium text-mist transition-colors duration-200 hover:border-ivory/40 hover:text-ivory"
              >
                Salir
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
