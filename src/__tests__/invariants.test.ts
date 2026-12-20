import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHANNELS,
  FINAL_DECREE_COPY,
  GALLERY_ITEMS,
  HERO_COPY,
  LINKS,
  MANIFESTO_COPY,
  MEDIA,
  SERVICES,
  SITE_CONFIG,
} from "../data/site";

const ALLOWED_EXTERNAL_URLS = new Set([
  "https://throne.com/goddessjuli",
  "https://t.me/goddessjjuli",
  "https://x.com/JuliBr4tty",
]);

describe("Invariantes de negocio, contenido y diseño (Goddess Juli)", () => {
  it("expone exactamente los 3 enlaces oficiales aprobados y ninguno no autorizado", () => {
    expect(Object.values(LINKS).sort()).toEqual(
      Array.from(ALLOWED_EXTERNAL_URLS).sort()
    );
    expect(CHANNELS).toHaveLength(3);
    for (const channel of CHANNELS) {
      expect(ALLOWED_EXTERNAL_URLS.has(channel.href)).toBe(true);
    }
    for (const service of SERVICES) {
      expect(ALLOWED_EXTERNAL_URLS.has(service.ctaHref)).toBe(true);
      expect(ALLOWED_EXTERNAL_URLS.has(service.secondaryHref)).toBe(true);
    }
  });

  it("no publica tarifas fijas de sesiones ni cifras monetarias", () => {
    const allCopy = JSON.stringify({
      HERO_COPY,
      MANIFESTO_COPY,
      SERVICES,
      CHANNELS,
      FINAL_DECREE_COPY,
    });
    expect(allCopy).not.toMatch(/\$\s*\d+/);
    expect(allCopy).not.toMatch(/USD\s*\d+/i);
    expect(allCopy).not.toMatch(/\d+\s*min\s*=/i);
  });

  it("mantiene tono argentino con voseo y mensaje de tributo obligatorio", () => {
    expect(HERO_COPY.subtitle).toContain("Tributá");
    expect(HERO_COPY.protocol.toLowerCase()).toContain("tributo");
    expect(FINAL_DECREE_COPY.headline).toContain("Tributan");
    expect(FINAL_DECREE_COPY.footnote.toLowerCase()).toContain("timewasters");
  });

  it("garantiza que todos los medios curados existen en public/images y declaran dimensiones explícitas (CLS < 0.1)", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const assets = [...Object.values(MEDIA), ...GALLERY_ITEMS];

    for (const asset of assets) {
      const filePath = path.join(publicDir, asset.src.replace(/^\//, ""));
      expect(fs.existsSync(filePath), `Falta imagen ${asset.src}`).toBe(true);
      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.alt.trim().length).toBeGreaterThan(10);
    }

    expect(fs.existsSync(path.join(publicDir, "images/og-cover.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, "favicon.svg"))).toBe(true);
  });

  it("cumple el protocolo anti-slop sin emojis en copy UI ni simbología artificial", () => {
    const uiStrings = JSON.stringify({
      SITE_CONFIG,
      HERO_COPY,
      MANIFESTO_COPY,
      SERVICES,
      CHANNELS,
      FINAL_DECREE_COPY,
    });

    expect(uiStrings).not.toMatch(/DOSSIER\s*\d+/i);
    expect(uiStrings).not.toContain("↑↓");
    expect(uiStrings).not.toContain("Pulsa ESC");
    expect(uiStrings).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });
});
