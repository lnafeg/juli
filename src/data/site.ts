export interface ExternalChannel {
  id: "throne" | "telegram" | "twitter";
  name: string;
  handle: string;
  href: string;
  stepTag: string;
  description: string;
  conditionNote?: string;
  ctaLabel: string;
  primary?: boolean;
}

export interface ServiceOption {
  id: string;
  title: string;
  tag: string;
  description: string;
  operationalDetails: Array<{ label: string; value: string; isPlaceholder?: boolean }>;
  image: MediaAsset;
  ctaLabel: string;
  ctaHref: string;
  ctaExternal: boolean;
}

export interface MediaAsset {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
  objectPosition?: string;
}

export interface OperationalItem {
  label: string;
  value: string;
  isPlaceholder?: boolean;
}

export interface FaqItem {
  question: string;
  answer: string;
  isPlaceholder?: boolean;
}

export const SITE_CONFIG = {
  brandName: "Goddess Juli",
  handle: "@JuliBr4tty",
  telegramHandle: "@goddessjjuli",
  throneHandle: "throne.com/goddessjuli",
  location: "Argentina",
  initialTributeEur: 30.85,
  initialTributeLabel: "30,85 €",
  initialTributeItemName: "In1tial",
  signature: "REAL GODDESS",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://goddess-juli.pages.dev",
  metaTitle: "Goddess Juli (@JuliBr4tty) | SPOIL ME — Tributos y agenda",
  metaDescription:
    "Findom argentina. Empezá por el In1tial (30,85 €) en Throne, después escribime por Telegram con el comprobante y mirá las fechas que abro en la agenda.",
  adultNotice: "Sitio exclusivo para mayores de 18 años.",
} as const;

export const LINKS = {
  throne: "https://throne.com/goddessjuli",
  throneInitial:
    "https://throne.com/goddessjuli/item/6C34CAED-DB57-4325-8CFA-644C0E7DC9E6",
  telegram: "https://t.me/goddessjjuli",
  twitter: "https://x.com/JuliBr4tty",
} as const;

/**
 * Distribución aprobada de las 7 fotografías curadas (0 repeticiones):
 * - Hero: portrait-wine.jpg
 * - Servicios (4 pestañas): luxury-heels.jpg, obsidian-boots.jpg, golden-key.jpg, presencial-sub.jpg
 * - Galería (2 fotos): tribute-wallet.jpg, leather-boots.jpg
 */
export const MEDIA = {
  heroPortrait: {
    src: "/images/portrait-wine.jpg",
    alt: "Torso de Juli en top y jogging borgoña con pelo oscuro largo, sin mostrar el rostro, fotografiado en interior con luz natural",
    width: 1098,
    height: 1400,
    caption: "Goddess Juli — Argentina",
    objectPosition: "50% 22%",
  },
  serviceTributes: {
    src: "/images/luxury-heels.jpg",
    alt: "Zapatos rojos destalonados de charol con hebilla dorada dentro de una caja de terciopelo borgoña",
    width: 1050,
    height: 1400,
    caption: "Wishlist en Throne",
    objectPosition: "50% 50%",
  },
  serviceVideocalls: {
    src: "/images/obsidian-boots.jpg",
    alt: "Vista en primera persona hacia abajo de botas negras de caña alta y pantalón negro sobre vereda de baldosas grises",
    width: 1050,
    height: 1400,
    caption: "Sesiones online",
    objectPosition: "50% 55%",
  },
  serviceCustoms: {
    src: "/images/golden-key.jpg",
    alt: "Mano de Juli sosteniendo una llave metálica dorada en primer plano, con short de jean deshilachado detrás bajo luz violeta",
    width: 1400,
    height: 1050,
    caption: "Contenido y pedidos",
    objectPosition: "50% 42%",
  },
  servicePresencial: {
    src: "/images/presencial-sub.jpg",
    alt: "Vista desde arriba en habitación con piso de madera: Juli sostiene un café helado mientras una persona con capucha negra permanece arrodillada frente a sus pies descalzos",
    width: 1225,
    height: 1400,
    caption: "Encuentros presenciales",
    objectPosition: "50% 45%",
  },
  galleryWallet: {
    src: "/images/tribute-wallet.jpg",
    alt: "Escena en interior con piso de madera: Juli de pie en culotte de encaje borgoña mientras una persona arrodillada con capucha negra sostiene una billetera de cuero marrón con la boca",
    width: 1050,
    height: 1400,
    caption: "Tributo directo",
    objectPosition: "50% 45%",
  },
  galleryLeatherBoots: {
    src: "/images/leather-boots.jpg",
    alt: "Botas altas arrugadas de cuero marrón oscuro con taco fino negro apoyadas sobre papel de seda blanco dentro de su caja",
    width: 823,
    height: 1400,
    caption: "Mis caprichos",
    objectPosition: "50% 50%",
  },
} as const satisfies Record<string, MediaAsset>;

export const HERO_COPY = {
  locationTag: "SPOIL ME — Argentina",
  title: SITE_CONFIG.brandName,
  subtitle: "Princess is back. Tributá, cumplí y no me hagas perder el tiempo.",
  protocol:
    "Empezá por el «In1tial» (30,85 €) en Throne dejando un nombre distintivo para que te tenga en cuenta. Yo decido si hay sesión, cuánto dura y cómo sigue.",
  primaryCta: "Tributar In1tial (30,85 €)",
  secondaryCta: "Ver fechas",
} as const;

export const RULES_COPY = {
  sectionTitle: "Cómo funciona antes de escribirme",
  lead:
    "Acá no hay chamuyo ni atención gratis. Tributar en Throne es la forma seria de que te tenga en cuenta y te dé prioridad.",
  steps: [
    {
      title: "1. Tributá el «In1tial» (30,85 €) en Throne",
      detail:
        "Es la forma seria de empezar y que te tenga en cuenta. Dejá un nombre distintivo al tributar para que te reconozca. Escribir sin tributar normalmente no sirve, pero yo decido si alguien me interesa o me es útil.",
    },
    {
      title: "2. Después escribime por Telegram con el comprobante",
      detail:
        "Mandame captura del tributo en Throne, el nombre que dejaste y qué buscás. Respeto siempre, sin exigir ni quejarte: si te pasás, puedo bloquearte.",
    },
    {
      title: "3. Si hay fechas abiertas, elegís horario",
      detail:
        "En la agenda solo muestro los días que abro. Elegís horario, se aparta 15 minutos con un código y yo confirmo el comprobante y la cita. No garantizo duración fija ni resultado.",
    },
  ],
  operationalTitle: "Normas",
  operationalItems: [
    {
      label: "Tributo inicial",
      value:
        "«In1tial» — 30,85 € en Throne (debajo podés ver el aprox. en tu moneda). Es para que te tenga en cuenta; yo decido si hay sesión, cuánto dura y si pido más tributos.",
    },
    {
      label: "Trato y respeto",
      value:
        "Dejá siempre un nombre distintivo al tributar en Throne para ubicarte. Respeto ante todo, sin exigir ni quejarte. Puedo bloquear si no cumplís; el desbloqueo es de pago.",
    },
    {
      label: "Mis cuentas oficiales",
      value:
        "Solo estoy en @JuliBr4tty (X), @goddessjjuli (Telegram) y throne.com/goddessjuli. Revisá el enlace fijado en mi bio de X para evitar cuentas falsas.",
    },
  ] as readonly OperationalItem[],
} as const;

export const SERVICES: readonly ServiceOption[] = [
  {
    id: "tributos",
    title: "Tributos y regalos en Throne",
    tag: "Paso 1 en Throne",
    description:
      "La puerta de entrada. Enviás el «In1tial» (30,85 €) o un regalo de mi lista en Throne dejando un nombre distintivo para que te reconozca.",
    operationalDetails: [
      { label: "Artículo", value: "In1tial — 30,85 € (cobrado en Throne)" },
    ],
    image: MEDIA.serviceTributes,
    ctaLabel: "Enviar In1tial (30,85 €) en Throne",
    ctaHref: LINKS.throneInitial,
    ctaExternal: true,
  },
  {
    id: "videollamadas",
    title: "Sesiones virtuales",
    tag: "Chat, llamada o videollamada",
    description:
      "Atención virtual por chat, llamada o videollamada cuando abro fechas o lo acordamos después de tributar. Sin duración fija ni precio garantizado antes de hablar; yo decido si hay sesión, cuánto dura y si pido más tributos.",
    operationalDetails: [
      {
        label: "Disponibilidad",
        value: "No tengo horario fijo: mirá solo las fechas que abro en la agenda.",
      },
    ],
    image: MEDIA.serviceVideocalls,
    ctaLabel: "Ver fechas",
    ctaHref: "#reservas",
    ctaExternal: false,
  },
  {
    id: "customs",
    title: "Contenido, pedidos y tareas",
    tag: "Después de tributar",
    description:
      "Contenido, videos, pedidos a medida y tareas por Telegram o mensaje. Lo evalúo después del tributo inicial y sin resultado garantizado.",
    operationalDetails: [],
    image: MEDIA.serviceCustoms,
    ctaLabel: "Ver pasos para coordinar",
    ctaHref: "#canales",
    ctaExternal: false,
  },
  {
    id: "presenciales",
    title: "Sesiones presenciales",
    tag: "Solo cuando las anuncio",
    description:
      "Encuentros presenciales solo cuando anuncio fechas puntuales y te evalúo antes. No tengo agenda presencial fija ni ubicación publicada.",
    operationalDetails: [],
    image: MEDIA.servicePresencial,
    ctaLabel: "Leer normas y canales",
    ctaHref: "#reglas",
    ctaExternal: false,
  },
] as const;

export const GALLERY_ITEMS: readonly MediaAsset[] = [
  MEDIA.galleryWallet,
  MEDIA.galleryLeatherBoots,
] as const;

export const SOCIAL_PROOF_PLACEHOLDER = {
  title: "Pruebas verificadas",
  body: "",
} as const;

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "¿Puedo escribirte por Telegram antes de tributar?",
    answer:
      "Tributar el «In1tial» (30,85 €) en Throne es la forma seria de que te tenga en cuenta y te dé prioridad. Escribir sin tributar normalmente no sirve, aunque yo decido si alguien me interesa o me es útil.",
  },
  {
    question: "¿Cómo funciona la agenda?",
    answer:
      "No tengo horario fijo: solo muestro los días que abro. Si hay una franja libre, el sitio te aparta el lugar 15 minutos con un código (GJ-XXXXXXXX); enviás el regalo en Throne dejando ese código y yo confirmo el comprobante y la cita.",
  },
  {
    question: "¿Qué pasa si me olvido de pegar el código en Throne?",
    answer:
      "Nunca se confirma a ciegas por el monto. Queda pendiente para que yo lo revise y decida desde mi panel.",
  },
  {
    question: "¿Necesito crear cuenta antes de pagar?",
    answer:
      "No. Podés reservar sin cuenta y activarla después, o crearla antes si querés guardar tu alias, Telegram, zona horaria y notas. Tener cuenta no te da acceso a mí ni prioridad hasta confirmar un pago, y podés borrar tus datos cuando quieras.",
  },
  {
    question: "¿Qué horarios y condiciones aplican?",
    answer:
      "No tengo horarios fijos ni tarifas de sesión cerradas publicadas. Aviso cada apertura y acordamos condiciones, límites y detalles en privado después de tributar.",
  },
] as const;

export const CHANNELS: readonly ExternalChannel[] = [
  {
    id: "throne",
    name: "Throne",
    handle: SITE_CONFIG.throneHandle,
    href: LINKS.throne,
    stepTag: "Paso 1 — Empezá acá",
    description:
      "Mi canal oficial para tributar (In1tial — 30,85 €), mi lista de deseos y el pago de sesiones.",
    ctaLabel: "Abrir Throne",
    primary: true,
  },
  {
    id: "telegram",
    name: "Telegram",
    handle: SITE_CONFIG.telegramHandle,
    href: LINKS.telegram,
    stepTag: "Paso 2 — Después de tributar",
    description:
      "Para coordinar contenido, pedidos, tareas y sesiones ya acordadas.",
    conditionNote:
      "Mandame captura del «In1tial» (30,85 €) y el nombre que dejaste en Throne.",
    ctaLabel: "Ir a Telegram",
  },
  {
    id: "twitter",
    name: "X / Twitter",
    handle: SITE_CONFIG.handle,
    href: LINKS.twitter,
    stepTag: "Avisos y verificación",
    description:
      "Avisos diarios, fechas que abro y verificación de mis enlaces.",
    ctaLabel: "Ver perfil en X",
  },
] as const;

export const FINAL_DECREE_COPY = {
  headline: "Si sabés a qué viniste, empezá por Throne o mirá las fechas.",
  supporting:
    "Empezá por el In1tial (30,85 €). Si solo venís a perder el tiempo, mejor seguí de largo.",
  ctaLabel: "Tributar In1tial (30,85 €)",
} as const;
