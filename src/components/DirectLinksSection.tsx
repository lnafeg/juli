"use client";

import React from "react";
import { ArrowUpRight, AtSign, Crown, Send } from "lucide-react";
import { CHANNELS } from "@/data/site";

const CHANNEL_ICONS = {
  throne: Crown,
  telegram: Send,
  twitter: AtSign,
} as const;

export function DirectLinksSection() {
  return (
    <section
      id="canales"
      className="relative scroll-mt-20 border-t hairline-subtle bg-void py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-medium tracking-tight text-ivory sm:text-5xl">
            Canales oficiales
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-mist sm:text-base">
            Respetá el orden: primero Throne, después Telegram con el comprobante.
            Cualquier otra cuenta fuera de estas tres es falsa.
          </p>
        </div>

        <div className="mt-10 divide-y divide-white/10 border-y hairline-gold">
          {CHANNELS.map((channel) => {
            const Icon = CHANNEL_ICONS[channel.id];

            return (
              <div
                key={channel.id}
                className="grid grid-cols-1 items-center gap-5 px-4 py-7 transition-colors duration-200 hover:bg-surface/75 sm:px-6 md:grid-cols-12"
              >
                <div className="flex items-center gap-4 md:col-span-5">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center border ${
                      channel.primary
                        ? "border-crimson-bright bg-crimson text-white"
                        : "hairline-gold bg-surface text-gold"
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                  </span>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.16em] text-gold">
                      {channel.stepTag}
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-medium text-ivory sm:text-3xl">
                      {channel.name}
                    </h3>
                    <a
                      href={channel.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-block font-mono text-xs text-mist hover:text-gold hover:underline"
                    >
                      {channel.handle}
                    </a>
                  </div>
                </div>

                <div className="md:col-span-4">
                  <p className="text-sm leading-relaxed text-mist">
                    {channel.description}
                  </p>
                  {channel.conditionNote && (
                    <p className="mt-2 border-l-2 border-gold/60 pl-3 text-xs font-medium text-ivory">
                      {channel.conditionNote}
                    </p>
                  )}
                </div>

                <div className="flex items-center md:col-span-3 md:justify-end">
                  <a
                    href={channel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] transition-colors duration-200 md:w-auto ${
                      channel.primary
                        ? "bg-crimson text-white hover:bg-[#dc1e63]"
                        : "border hairline-subtle text-ivory hover:border-gold hover:text-gold"
                    }`}
                  >
                    <span>{channel.ctaLabel}</span>
                    <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
