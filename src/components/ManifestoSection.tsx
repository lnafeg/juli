"use client";

import React from "react";
import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import { FAQ_ITEMS, RULES_COPY, SOCIAL_PROOF_PLACEHOLDER } from "@/data/site";
import { MASK_REVEAL_VARIANTS, VIEWPORT_ONCE } from "@/lib/motion";

const SHOW_PLACEHOLDERS = process.env.NEXT_PUBLIC_SHOW_PLACEHOLDERS === "true";

export function ManifestoSection() {
  const visibleOperationalItems = RULES_COPY.operationalItems.filter(
    (item) => SHOW_PLACEHOLDERS || !item.isPlaceholder
  );
  const visibleFaqItems = FAQ_ITEMS.filter(
    (faq) => SHOW_PLACEHOLDERS || !faq.isPlaceholder
  );
  const showProofPlaceholder =
    SHOW_PLACEHOLDERS || !SOCIAL_PROOF_PLACEHOLDER.body.includes("[COMPLETAR POR JULI");

  return (
    <section
      id="reglas"
      className="relative scroll-mt-20 border-t hairline-subtle bg-surface/55 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_ONCE}
          className="max-w-3xl"
        >
          <motion.h2
            variants={MASK_REVEAL_VARIANTS}
            custom={0}
            className="font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl"
          >
            {RULES_COPY.sectionTitle}
          </motion.h2>
          <motion.p
            variants={MASK_REVEAL_VARIANTS}
            custom={0.08}
            className="mt-4 text-base leading-relaxed text-mist sm:text-lg"
          >
            {RULES_COPY.lead}
          </motion.p>
        </motion.div>

        <ol className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {RULES_COPY.steps.map((step) => (
            <li key={step.title} className="border hairline-subtle bg-void/80 p-6">
              <h3 className="text-base font-semibold text-ivory">{step.title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-mist">{step.detail}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="border hairline-gold bg-void/75 p-6 sm:p-8 lg:col-span-7">
            <div className="flex items-center gap-2.5 text-gold">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
              <h3 className="font-display text-2xl font-medium text-ivory sm:text-3xl">
                {RULES_COPY.operationalTitle}
              </h3>
            </div>

            <dl className="mt-6 divide-y divide-white/10">
              {visibleOperationalItems.map((item) => (
                <div key={item.label} className="py-4 first:pt-0 last:pb-0">
                  <dt className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">
                    {item.label}
                  </dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-mist">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <div className="border hairline-subtle bg-void/75 p-6">
              <h3 className="font-display text-2xl font-medium text-ivory">
                Preguntas frecuentes
              </h3>
              <div className="mt-4 divide-y divide-white/10">
                {visibleFaqItems.map((faq) => (
                  <details key={faq.question} className="group py-3.5 first:pt-0 last:pb-0">
                    <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ivory hover:text-gold">
                      <span>{faq.question}</span>
                      <span
                        aria-hidden="true"
                        className="text-gold transition-transform group-open:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-sm leading-relaxed text-mist">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </div>

            {showProofPlaceholder && (
              <aside className="border border-dashed hairline-gold bg-surface p-6">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
                  {SOCIAL_PROOF_PLACEHOLDER.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-mist">
                  {SOCIAL_PROOF_PLACEHOLDER.body}
                </p>
              </aside>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
