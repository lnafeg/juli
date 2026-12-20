"use client";

import React, { useEffect, useState } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { LINKS, SITE_CONFIG } from "@/data/site";
import { STAGE_SPRING } from "@/lib/motion";
import { CrownMonogram } from "./CrownMonogram";

const NAV_ITEMS = [
  { id: "manifiesto", label: "Sobre mí" },
  { id: "servicios", label: "Cómo servir" },
  { id: "presencia", label: "Presencia" },
  { id: "enlaces", label: "Enlaces" },
] as const;

export function SiteHeader() {
  const [activeId, setActiveId] = useState<string>("");
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      Boolean
    ) as HTMLElement[];

    if (sections.length === 0) return;

    const hero = document.getElementById("inicio");
    const observed = hero ? [hero, ...sections] : sections;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id === "inicio" ? "" : visible[0].target.id);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35] }
    );

    observed.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b hairline-subtle bg-void/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
        <a
          href="#inicio"
          className="flex min-h-[44px] items-center gap-3 text-gold transition-opacity duration-200 hover:opacity-90"
          aria-label={`${SITE_CONFIG.brandName} — Ir al inicio`}
        >
          <CrownMonogram className="h-8 w-8" />
          <div className="flex flex-col leading-none">
            <span className="font-display text-xl font-semibold tracking-wide text-ivory">
              {SITE_CONFIG.brandName}
            </span>
            <span className="text-[11px] tracking-[0.18em] text-mist">
              {SITE_CONFIG.handle}
            </span>
          </div>
        </a>

        <nav aria-label="Navegación principal" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li key={item.id} className="relative">
                  <a
                    href={`#${item.id}`}
                    className={`relative inline-flex min-h-[44px] items-center px-4 text-sm font-medium transition-colors duration-200 ${
                      isActive ? "text-ivory" : "text-mist hover:text-ivory"
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-active-underline"
                        transition={STAGE_SPRING}
                        className="absolute inset-x-4 bottom-2 h-px bg-gold"
                      />
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <a
          href={LINKS.throne}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex min-h-[44px] items-center gap-1.5 bg-crimson px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors duration-200 hover:bg-[#dc1e63] sm:px-5"
        >
          <span>Tributar</span>
          <ArrowUpRight
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </a>
      </div>

      <motion.div
        aria-hidden="true"
        style={{ scaleX }}
        className="h-[2px] origin-left bg-gradient-to-r from-gold via-crimson-bright to-gold"
      />
    </header>
  );
}
