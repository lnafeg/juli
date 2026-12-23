import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHANNELS,
  FAQ_ITEMS,
  FINAL_DECREE_COPY,
  GALLERY_ITEMS,
  HERO_COPY,
  LINKS,
  MEDIA,
  RULES_COPY,
  SERVICES,
  SITE_CONFIG,
} from "../data/site";
import { ADULT_GATE_STORAGE_KEY } from "../components/EntranceRitual";

const ALLOWED_EXTERNAL_URLS = new Set([
  "https://throne.com/goddessjuli",
  "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
  "https://t.me/goddessjjuli",
  "https://x.com/JuliBr4tty",
]);

describe("Invariantes de negocio, embudo, fotos y diseño (Parte 1)", () => {
  it("expone exactamente los 3 enlaces oficiales aprobados y ninguno no autorizado", () => {
    expect(Object.values(LINKS).sort()).toEqual(Array.from(ALLOWED_EXTERNAL_URLS).sort());
    expect(CHANNELS).toHaveLength(3);
    for (const channel of CHANNELS) {
      expect(ALLOWED_EXTERNAL_URLS.has(channel.href)).toBe(true);
    }
    for (const service of SERVICES) {
      if (service.ctaExternal) {
        expect(ALLOWED_EXTERNAL_URLS.has(service.ctaHref)).toBe(true);
      } else {
        expect(service.ctaHref.startsWith("#")).toBe(true);
      }
    }
  });

  it("muestra el tributo inicial oficial In1tial (30,85 €) y elimina la contradicción del embudo", () => {
    expect(SITE_CONFIG.initialTributeEur).toBe(30.85);
    expect(SITE_CONFIG.initialTributeItemName).toBe("In1tial");
    expect(HERO_COPY.primaryCta).toContain("30,85 €");
    expect(HERO_COPY.secondaryCta.toLowerCase()).not.toContain("telegram");

    // Ningún servicio tiene un botón falso "Consultar / Tributar primero" apuntando a Throne
    const throneServices = SERVICES.filter(
      (s) => s.ctaHref === LINKS.throne || s.ctaHref === LINKS.throneInitial
    );
    expect(throneServices).toHaveLength(1);
    for (const service of SERVICES) {
      expect(service.ctaLabel.toLowerCase()).not.toContain("consultar / tributar");
    }

    // Telegram aparece solo como paso posterior al tributo con condición explícita
    const telegramChannel = CHANNELS.find((c) => c.id === "telegram");
    expect(telegramChannel?.stepTag.toLowerCase()).toContain("después de tributar");
    expect(telegramChannel?.conditionNote?.toLowerCase()).toContain("30,85 €");
  });

  it("asigna las 7 fotografías curadas sin ninguna repetición y con alt descriptivos reales", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const usedInSections = [
      MEDIA.heroPortrait.src,
      ...SERVICES.map((s) => s.image.src),
      ...GALLERY_ITEMS.map((g) => g.src),
    ];

    expect(usedInSections).toHaveLength(7);
    expect(new Set(usedInSections).size).toBe(7);

    for (const asset of Object.values(MEDIA)) {
      const filePath = path.join(publicDir, asset.src.replace(/^\//, ""));
      expect(fs.existsSync(filePath), `Falta imagen ${asset.src}`).toBe(true);
      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.alt.trim().length).toBeGreaterThan(20);
      expect(asset.alt.toLowerCase()).not.toContain("editorial");
      expect(asset.alt.toLowerCase()).not.toContain("perspectiva dominante");
    }

    expect(GALLERY_ITEMS.map((g) => g.src)).toEqual([
      "/images/tribute-wallet.jpg",
      "/images/leather-boots.jpg",
    ]);
  });

  it("conserva el tono rioplatense con voseo, primera persona y cero emojis/slop", () => {
    expect(HERO_COPY.subtitle).toContain("Tributá");
    expect(FINAL_DECREE_COPY.supporting.toLowerCase()).toContain("perder el tiempo");

    const allCopy = JSON.stringify({
      SITE_CONFIG,
      HERO_COPY,
      RULES_COPY,
      SERVICES,
      FAQ_ITEMS,
      CHANNELS,
      FINAL_DECREE_COPY,
    });

    expect(allCopy).not.toContain("[COMPLETAR POR JULI");
    // Frases reales verificadas en la bio de @JuliBr4tty en X (con contención: REAL GODDESS una sola vez)
    expect(HERO_COPY.locationTag).toContain("SPOIL ME");
    expect(HERO_COPY.subtitle).toContain("Princess is back");
    const realGoddessMatches = allCopy.match(/REAL GODDESS/gi) ?? [];
    expect(realGoddessMatches).toHaveLength(1);

    // Prohibido lenguaje interno/redundante en copy público
    expect(allCopy).not.toMatch(/manual|manualmente|post-tributo|doble j|\bTributes\b|enlaces m[áa]gicos|passkey/i);
    expect(allCopy).not.toMatch(/Juli decide|Juli revisa|Zona habitual de Juli|sin tributo no|se ignora|[úu]nicamente despu[ée]s/i);

    // Bloqueo contra promesas no confirmadas, ubicaciones fijas transitorias y copy genérico antiguo
    expect(allCopy).not.toMatch(/humillaci[oó]n financiera/i);
    expect(allCopy).not.toMatch(/drenajes guiados/i);
    expect(allCopy).not.toMatch(/adoraci[oó]n de pies/i);
    expect(allCopy).not.toMatch(/cashmeets?/i);
    expect(allCopy).not.toMatch(/confirma la cita cuando entra/i);
    expect(allCopy).not.toMatch(/recoleta/i);
    expect(allCopy).not.toMatch(/tareas gratis/i);
    expect(allCopy).not.toMatch(/sesiones dobles/i);
    expect(allCopy).not.toMatch(/devoci[oó]n/i);
    expect(allCopy).not.toMatch(/solo selectos/i);
    expect(allCopy).not.toMatch(/DOSSIER\s*\d+/i);
    expect(allCopy).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it("persiste la puerta +18 en localStorage, sale a /salida/ y provee páginas legales y portales", () => {
    expect(ADULT_GATE_STORAGE_KEY).toBeTruthy();

    const gateCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/EntranceRitual.tsx"),
      "utf8"
    );
    expect(gateCode).toContain("window.localStorage");
    expect(gateCode).not.toContain("sessionStorage");
    expect(gateCode).not.toContain("google.com");
    expect(gateCode).toContain("/salida/");

    for (const routeFile of [
      "src/app/salida/page.tsx",
      "src/app/privacidad/page.tsx",
      "src/app/terminos/page.tsx",
      "src/app/mi-acceso/page.tsx",
      "src/app/admin/page.tsx",
    ]) {
      expect(fs.existsSync(path.resolve(process.cwd(), routeFile)), `Falta ${routeFile}`).toBe(
        true
      );
    }
  });

  it("verifica el artículo oficial In1tial en código y out/, oculta detalles técnicos de Turnstile y actualiza /mi-acceso/", () => {
    const OFFICIAL_INITIAL_URL =
      "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6";
    expect(LINKS.throneInitial).toBe(OFFICIAL_INITIAL_URL);

    const outIndexPath = path.resolve(process.cwd(), "out/index.html");
    if (fs.existsSync(outIndexPath)) {
      const html = fs.readFileSync(outIndexPath, "utf8");
      const itemMatches = html.match(/https:\/\/throne\.com\/goddessjuli\/item\/[^\s"'<>\\]+/gi) ?? [];
      expect(itemMatches.length).toBeGreaterThanOrEqual(3);
      for (const href of itemMatches) {
        expect(href).toBe(OFFICIAL_INITIAL_URL);
      }
    }

    const turnstileCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/TurnstileWidget.tsx"),
      "utf8"
    );
    const renderedSection = turnstileCode.slice(turnstileCode.lastIndexOf("if (!SITE_KEY)"));
    expect(renderedSection).not.toContain("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    expect(renderedSection).not.toMatch(/turnstile/i);
    expect(renderedSection).not.toMatch(/pendiente de configurar/i);

    const miAccesoPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/mi-acceso/page.tsx"),
      "utf8"
    );
    expect(miAccesoPage).toContain("Mi cuenta y acceso");
    expect(miAccesoPage.toLowerCase()).not.toContain("post-pago");

    const heroCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/HeroStage.tsx"),
      "utf8"
    );
    expect(heroCode).not.toContain("telegramHandle");
    expect(heroCode).not.toContain("@goddessjjuli");
    expect(heroCode).toContain("Después de tributar, escribime por Telegram con el comprobante.");

    const calendarCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/BookingCalendar.tsx"),
      "utf8"
    );
    expect(calendarCode).not.toContain("Mostramos directamente");
    expect(calendarCode).toContain("Solo muestro los días que abro");
    expect(calendarCode).toContain("Ahora mismo no tengo fechas abiertas");
    expect(calendarCode).toContain("Cuando abra, aparecerán acá.");
  });
});
