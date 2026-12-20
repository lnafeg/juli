export interface ExternalChannel {
  id: "throne" | "telegram" | "twitter";
  name: string;
  handle: string;
  href: string;
  eyebrow: string;
  description: string;
  ctaLabel: string;
  primary?: boolean;
}

export interface ServiceRitual {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  protocol: string;
  image: MediaAsset;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
}

export interface MediaAsset {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
  objectPosition?: string;
}

export const SITE_CONFIG = {
  brandName: "Goddess Juli",
  handle: "@JuliBr4tty",
  tagline: "REAL GODDESS — SPOIL ME",
  location: "Argentina",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://goddess-juli.pages.dev",
  metaTitle: "Goddess Juli (@JuliBr4tty) | Real Goddess — Spoil Me",
  metaDescription:
    "Tu diosa argentina. Findom, tributos en Throne, sesiones exclusivas y customs. Tributo inicial obligatorio para contactarme.",
  adultNotice: "Espacio exclusivo para mayores de 18 años.",
} as const;

export const LINKS = {
  throne: "https://throne.com/goddessjuli",
  telegram: "https://t.me/goddessjjuli",
  twitter: "https://x.com/JuliBr4tty",
} as const;

/**
 * Catálogo central de fotografías curadas en /public/images/.
 * Para reemplazar cualquier imagen en el futuro, basta con sustituir
 * el archivo en public/images/ manteniendo el nombre o actualizando src aquí.
 */
export const MEDIA = {
  heroPortrait: {
    src: "/images/portrait-wine.jpg",
    alt: "Retrato editorial de Goddess Juli en conjunto borgoña con gesto dominante",
    width: 1098,
    height: 1400,
    caption: "Presencia y control",
    objectPosition: "50% 25%",
  },
  heroHeels: {
    src: "/images/luxury-heels.jpg",
    alt: "Stilettos rojos charolados con hebilla dorada dentro de caja de terciopelo",
    width: 1050,
    height: 1400,
    caption: "Tributos & Spoiling",
    objectPosition: "50% 50%",
  },
  obsidianBoots: {
    src: "/images/obsidian-boots.jpg",
    alt: "Botas negras de cuero de Goddess Juli desde perspectiva dominante",
    width: 1050,
    height: 1400,
    caption: "Adoración y disciplina",
    objectPosition: "50% 55%",
  },
  tributeWallet: {
    src: "/images/tribute-wallet.jpg",
    alt: "Escena findom con encaje borgoña y sumiso arrodillado ofreciendo billetera",
    width: 1050,
    height: 1400,
    caption: "Obediencia financiera",
    objectPosition: "50% 45%",
  },
  goldenKey: {
    src: "/images/golden-key.jpg",
    alt: "Mano de Goddess Juli sosteniendo llave dorada en plano editorial",
    width: 1400,
    height: 1050,
    caption: "Customs & Keyholding",
    objectPosition: "50% 40%",
  },
  leatherBoots: {
    src: "/images/leather-boots.jpg",
    alt: "Botas altas de cuero chocolate con taco aguja sobre papel de seda",
    width: 823,
    height: 1400,
    caption: "Caprichos de lujo",
    objectPosition: "50% 50%",
  },
  presencialSub: {
    src: "/images/presencial-sub.jpg",
    alt: "Sesión presencial con café helado y sumiso arrodillado a sus pies",
    width: 1225,
    height: 1400,
    caption: "Sesiones presenciales en Argentina",
    objectPosition: "50% 45%",
  },
} as const satisfies Record<string, MediaAsset>;

export const HERO_COPY = {
  eyebrow: SITE_CONFIG.tagline,
  title: SITE_CONFIG.brandName,
  subtitle: "Tu diosa argentina. Tributá. Obedecé. Adorá.",
  protocol: "Tributo inicial obligatorio para contactarme.",
  primaryCta: "Tributar ahora",
  secondaryCta: "Telegram",
} as const;

export const MANIFESTO_COPY = {
  eyebrow: "Sobre la Diosa",
  quote:
    "No soy una más. Soy la diosa que te hace gastar, obedecer y volver por más.",
  paragraphs: [
    "Si llegaste hasta acá no es por casualidad. Buscás una presencia real que sepa exactamente cuánto valés y qué lugar ocupás frente a ella: el de complacer, tributar y disfrutar mientras perdés el control.",
    "Combino findom, humillación financiera elegante, sesiones online, customs a medida y encuentros presenciales selectos en Argentina. Mi atención es un privilegio que se gana con hechos, nunca con mensajes vacíos.",
  ],
  pillars: [
    {
      title: "Empezá tributando en mi Throne",
      detail:
        "Tu primer tributo abre la puerta y demuestra que hablás en serio desde el segundo uno.",
    },
    {
      title: "Después escribime por Telegram",
      detail:
        "Llegás con comprobante, claridad y respeto. Todo se coordina en privado.",
    },
    {
      title: "Los timewasters no existen acá",
      detail:
        "Si dudás, regateás o pedís atención gratis, simplemente quedás afuera.",
    },
  ],
} as const;

export const SERVICES: readonly ServiceRitual[] = [
  {
    id: "tributos",
    title: "Tributos & Spoiling",
    subtitle: "Throne Wishlist",
    description:
      "El punto de partida obligatorio. Consentime desde mi wishlist, cubrí mis caprichos diarios o enviá un tributo directo para demostrar tu devoción real.",
    protocol:
      "Tributos desde montos bajos en Throne. Ideal para presentarte como corresponde.",
    image: MEDIA.heroHeels,
    ctaLabel: "Consultar / Tributar primero",
    ctaHref: LINKS.throne,
    secondaryLabel: "Ir a Throne",
    secondaryHref: LINKS.throne,
  },
  {
    id: "videollamadas",
    title: "Videollamadas y sesiones online",
    subtitle: "Dominación en vivo",
    description:
      "Sesiones uno a uno donde mi voz, mi mirada y mis órdenes marcan cada minuto. Humillación financiera, drenajes guiados, tareas y control total en tiempo real.",
    protocol:
      "Sin tarifas públicas. Tributá tu acceso inicial y coordinamos modalidad en privado por Telegram.",
    image: MEDIA.obsidianBoots,
    ctaLabel: "Consultar / Tributar primero",
    ctaHref: LINKS.throne,
    secondaryLabel: "Escribir en Telegram",
    secondaryHref: LINKS.telegram,
  },
  {
    id: "customs",
    title: "Customs y contenido exclusivo",
    subtitle: "Hecho a tu medida",
    description:
      "Videos y sets personalizados con tu nombre, tus fetiches y mi estética bratty princess. Piezas privadas que no vas a encontrar en ningún feed público.",
    protocol:
      "Cada custom se cotiza en privado según idea y duración. Requiere tributo inicial previo.",
    image: MEDIA.goldenKey,
    ctaLabel: "Consultar / Tributar primero",
    ctaHref: LINKS.throne,
    secondaryLabel: "Pedir por Telegram",
    secondaryHref: LINKS.telegram,
  },
  {
    id: "presenciales",
    title: "Sesiones presenciales",
    subtitle: "Argentina — Solo selectos",
    description:
      "Encuentros reales para sumisos serios y verificados en Argentina. Adoración de botas y pies, cashmeets, servicio doméstico o sesiones de dominación de alto nivel.",
    protocol:
      "Disponibilidad limitada. Verificación y tributo previo indispensables antes de agendar.",
    image: MEDIA.presencialSub,
    ctaLabel: "Consultar / Tributar primero",
    ctaHref: LINKS.throne,
    secondaryLabel: "Consultar disponibilidad",
    secondaryHref: LINKS.telegram,
  },
] as const;

export const GALLERY_ITEMS: readonly MediaAsset[] = [
  MEDIA.heroHeels,
  MEDIA.leatherBoots,
  MEDIA.tributeWallet,
  MEDIA.goldenKey,
  MEDIA.obsidianBoots,
  MEDIA.presencialSub,
] as const;

export const CHANNELS: readonly ExternalChannel[] = [
  {
    id: "throne",
    name: "Throne Wishlist",
    handle: "throne.com/goddessjuli",
    href: LINKS.throne,
    eyebrow: "Canal prioritario",
    description:
      "Tributos directos, regalos y caprichos. El primer paso obligatorio antes de escribirme.",
    ctaLabel: "Tributar ahora",
    primary: true,
  },
  {
    id: "telegram",
    name: "Telegram Privado",
    handle: "@goddessjjuli",
    href: LINKS.telegram,
    eyebrow: "Coordinación directa",
    description:
      "Escribime únicamente después de tributar para sesiones online, customs o presenciales.",
    ctaLabel: "Abrir Telegram",
  },
  {
    id: "twitter",
    name: "X / Twitter",
    handle: "@JuliBr4tty",
    href: LINKS.twitter,
    eyebrow: "Presencia diaria",
    description:
      "Actualizaciones, sesiones reales, avisos de disponibilidad y momentos de mi día.",
    ctaLabel: "Seguir en X",
  },
] as const;

export const FINAL_DECREE_COPY = {
  eyebrow: "Última advertencia",
  headline: "Los buenos sumisos no preguntan. Tributan.",
  supporting:
    "Tributos desde montos bajos en Throne. Sesiones y customs se cotizan en privado.",
  ctaLabel: "Tributar ahora en Throne",
  footnote: "Timewasters serán ignorados.",
} as const;
