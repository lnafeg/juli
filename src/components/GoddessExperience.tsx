"use client";

import React, { useCallback, useState } from "react";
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

export function GoddessExperience() {
  const [entered, setEntered] = useState(false);

  const handleEntered = useCallback(() => {
    setEntered(true);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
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
      <FinalDecree />
    </MotionConfig>
  );
}
