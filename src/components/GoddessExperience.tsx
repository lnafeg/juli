"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { BookingCalendar } from "./BookingCalendar";
import { DirectLinksSection } from "./DirectLinksSection";
import { EntranceRitual } from "./EntranceRitual";
import { FinalDecree } from "./FinalDecree";
import { HeroStage } from "./HeroStage";
import { ManifestoSection } from "./ManifestoSection";
import { PresenceGallery } from "./PresenceGallery";
import { ServicesAtelier } from "./ServicesAtelier";
import { SiteHeader } from "./SiteHeader";

const MOTION_PREF_KEY = "goddess_juli_reduced_motion";

export function GoddessExperience() {
  const [entered, setEntered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MOTION_PREF_KEY);
      if (saved === "1") setReducedMotion(true);
    } catch {
      // Ignorar si localStorage está restringido
    }
  }, []);

  useEffect(() => {
    document.body.classList.toggle("reduced-motion", reducedMotion);
  }, [reducedMotion]);

  const handleEntered = useCallback(() => {
    setEntered(true);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOTION_PREF_KEY, next ? "1" : "0");
      } catch {
        // Sin persistencia si el navegador bloquea storage
      }
      return next;
    });
  }, []);

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <EntranceRitual onEntered={handleEntered} />
      <SiteHeader />
      <main id="contenido-principal">
        <HeroStage ready={entered} />
        <ManifestoSection />
        <ServicesAtelier />
        <BookingCalendar />
        <PresenceGallery />
        <DirectLinksSection />
      </main>
      <FinalDecree
        reducedMotion={reducedMotion}
        onToggleReducedMotion={handleToggleReducedMotion}
      />
    </MotionConfig>
  );
}
