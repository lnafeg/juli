import type { Transition, Variants } from "framer-motion";

/**
 * Sistema de movimiento unificado:
 * - 1 curva bezier editorial orgánica + 1 spring limpio
 * - 2 duraciones base (micro 160ms, transición de panel/escena 320–520ms)
 * - Solo propiedades aceleradas por GPU: transform, opacity y clip-path
 */
export const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const;

export const MICRO_TRANSITION: Transition = {
  duration: 0.18,
  ease: EDITORIAL_EASE,
};

export const PANEL_TRANSITION: Transition = {
  duration: 0.34,
  ease: EDITORIAL_EASE,
};

export const STAGE_SPRING: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

export const MASK_REVEAL_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    y: 22,
    clipPath: "inset(0 0 18% 0)",
  },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    clipPath: "inset(0 0 0% 0)",
    transition: {
      duration: 0.56,
      delay,
      ease: EDITORIAL_EASE,
    },
  }),
};

export const IMAGE_CURTAIN_VARIANTS: Variants = {
  hidden: {
    opacity: 0.25,
    scale: 1.06,
    clipPath: "inset(8% 0% 8% 0%)",
  },
  visible: (delay = 0) => ({
    opacity: 1,
    scale: 1,
    clipPath: "inset(0% 0% 0% 0%)",
    transition: {
      duration: 0.72,
      delay,
      ease: EDITORIAL_EASE,
    },
  }),
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.08,
} as const;
