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
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://goddess-juli.pages.dev",
  metaTitle: "Goddess Juli (@JuliBr4tty) | Findom Argentina y Agenda de Sesiones",
  metaDescription:
    "Findom argentina. Tributo inicial obligatorio In1tial (30,85 €) en Throne, reservas de videollamadas verificadas y coordinación privada.",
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
    caption: "Customs y keyholding",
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
    caption: "Caprichos reales",
    objectPosition: "50% 50%",
  },
} as const satisfies Record<string, MediaAsset>;

export const HERO_COPY = {
  locationTag: "Findom Argentina",
  title: SITE_CONFIG.brandName,
  subtitle: "Tributá. Cumplí. No me hagas perder el tiempo.",
  protocol:
    "Tributo inicial obligatorio: artículo «In1tial» (30,85 €) en Throne para empezar a hablar. Si venís a agendar una sesión, elegí horario directamente en el calendario.",
  primaryCta: "Tributar In1tial (30,85 €)",
  secondaryCta: "Reservar sesión en agenda",
} as const;

export const RULES_COPY = {
  sectionTitle: "Cómo funciona antes de escribirme",
  lead:
    "Acá no hay chamuyo ni atención gratis. Todo empieza por un pago real en Throne o una franja apartada en la agenda.",
  steps: [
    {
      title: "1. Pagá el tributo inicial «In1tial» (30,85 €) en Throne",
      detail:
        "Es el piso mínimo para presentarte. Sin tributo confirmado no leo mensajes ni respondo consultas sueltas.",
    },
    {
      title: "2. Recién ahí escribime por Telegram con comprobante",
      detail:
        "Mandás captura del tributo en Throne, tu alias y qué buscás (custom, sesión o presencial). Si escribís antes de tributar, quedás ignorado.",
    },
    {
      title: "3. Para sesiones en vivo, usá el calendario directo",
      detail:
        "Elegís horario en tu zona horaria, el sistema aparta el cupo 15 minutos con un código único y confirma la cita cuando entra tu regalo en Throne.",
    },
  ],
  operationalTitle: "Condiciones operativas y límites",
  operationalItems: [
    {
      label: "Tributo inicial mínimo",
      value:
        "Artículo «In1tial» — 30,85 € en Throne (importe oficial; debajo se muestra el aproximado en tu moneda).",
    },
    {
      label: "Tiempo de respuesta",
      value: "[COMPLETAR POR JULI: ej. dentro de 12–24 h en horario de Argentina tras validar comprobante]",
      isPlaceholder: true,
    },
    {
      label: "Límites estrictos",
      value: "[COMPLETAR POR JULI: listar qué prácticas SÍ y cuáles NO se aceptan en ningún caso]",
      isPlaceholder: true,
    },
    {
      label: "Cancelaciones y reembolsos",
      value: "[COMPLETAR POR JULI: tributos no reembolsables; política de reprogramación y no-show]",
      isPlaceholder: true,
    },
    {
      label: "Verificación de cuentas oficiales",
      value:
        "Mis únicos usuarios son @JuliBr4tty (X), @goddessjjuli (Telegram, con doble j) y throne.com/goddessjuli. Confirmá siempre el enlace fijado en la bio de X para evitar suplantadores.",
    },
  ] as readonly OperationalItem[],
} as const;

export const SERVICES: readonly ServiceOption[] = [
  {
    id: "tributos",
    title: "Tributo inicial y wishlist",
    tag: "Paso 1 en Throne",
    description:
      "La puerta de entrada. Enviás el artículo «In1tial» (30,85 €) o elegís un regalo de mi wishlist en Throne para habilitarte a escribirme.",
    operationalDetails: [
      { label: "Artículo oficial", value: "In1tial — 30,85 € (cobrado vía Throne)" },
      {
        label: "Qué incluye",
        value: "[COMPLETAR POR JULI: acceso a contacto inicial por Telegram + respuesta en X horas]",
        isPlaceholder: true,
      },
    ],
    image: MEDIA.serviceTributes,
    ctaLabel: "Enviar In1tial (30,85 €) en Throne",
    ctaHref: LINKS.throneInitial,
    ctaExternal: true,
  },
  {
    id: "videollamadas",
    title: "Videollamadas y sesiones online",
    tag: "Reserva por agenda",
    description:
      "Sesiones 1 a 1 en tiempo real: humillación financiera, drenajes guiados, tareas y control directo. Reservás franja horaria sin idas y vueltas.",
    operationalDetails: [
      {
        label: "Duración y plataforma",
        value: "[COMPLETAR POR JULI: ej. 15/30/45 min por Telegram Video / Zoom / Google Meet]",
        isPlaceholder: true,
      },
      {
        label: "Horarios habituales",
        value: "Consultá las franjas abiertas en la agenda semanal (hora Argentina y tu zona local).",
      },
    ],
    image: MEDIA.serviceVideocalls,
    ctaLabel: "Elegir horario en el calendario",
    ctaHref: "#reservas",
    ctaExternal: false,
  },
  {
    id: "customs",
    title: "Customs a medida",
    tag: "Pedido post-tributo",
    description:
      "Videos y sets hechos según tu pedido concreto. Nada reciclado de feeds públicos.",
    operationalDetails: [
      {
        label: "Plazo de entrega",
        value: "[COMPLETAR POR JULI: ej. entre 3 y 7 días hábiles tras confirmación de pago]",
        isPlaceholder: true,
      },
      {
        label: "Cotización",
        value: "[COMPLETAR POR JULI: desde X € según duración y temática; se acuerda en Telegram tras tributo inicial]",
        isPlaceholder: true,
      },
    ],
    image: MEDIA.serviceCustoms,
    ctaLabel: "Ver pasos para pedir un custom",
    ctaHref: "#canales",
    ctaExternal: false,
  },
  {
    id: "presenciales",
    title: "Sesiones presenciales",
    tag: "Argentina con screening",
    description:
      "Encuentros en persona únicamente para sumisos verificados: adoración de pies y botas, cashmeets o sesiones acordadas con antelación.",
    operationalDetails: [
      {
        label: "Ciudad y zona",
        value: "[COMPLETAR POR JULI: ciudad/barrio aproximado y modalidad de lugar]",
        isPlaceholder: true,
      },
      {
        label: "Screening obligatorio",
        value: "[COMPLETAR POR JULI: requisitos de verificación previa y seña en Throne]",
        isPlaceholder: true,
      },
    ],
    image: MEDIA.servicePresencial,
    ctaLabel: "Leer requisitos y canales",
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
  body: "[COMPLETAR POR JULI: agregar 2 o 3 capturas anonimizadas de tributos reales en Throne con permiso + confirmar enlace recíproco desde la bio de @JuliBr4tty en X hacia tu dominio propio.]",
} as const;

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "¿Puedo escribir por Telegram antes de tributar?",
    answer:
      "No. Si llegás sin comprobante del tributo inicial «In1tial» (30,85 €) en Throne, el mensaje se ignora directamente.",
  },
  {
    question: "¿Cómo funciona la reserva de una sesión en el calendario?",
    answer:
      "Elegís una franja libre, el sitio te bloquea el lugar por 15 minutos y te da un código único (GJ-XXXXXXXX). Comprás el artículo exacto en Throne pegando ese código en el mensaje del regalo; al confirmarse el pago, la cita queda aprobada.",
  },
  {
    question: "¿Qué pasa si me olvido de pegar el código en Throne?",
    answer:
      "La compra nunca se confirma a ciegas por el importe. Pasa a revisión manual para que Juli la verifique y te confirme o rechace desde su panel.",
  },
  {
    question: "¿Necesito crear cuenta antes de pagar?",
    answer:
      "No. Podés reservar como invitado y activar tu cuenta después de pagar, o crearla de forma opcional antes de reservar para guardar alias, Telegram, zona horaria y notas de límites. Tener cuenta no otorga acceso a Juli ni prioridad hasta confirmar un pago, y podés borrar tus datos cuando quieras.",
  },
  {
    question: "¿Qué horarios y límites aplican?",
    answer:
      "[COMPLETAR POR JULI: aclarar franja horaria habitual en Argentina, política de reprogramación con X horas de aviso y límites absolutos.]",
    isPlaceholder: true,
  },
] as const;

export const CHANNELS: readonly ExternalChannel[] = [
  {
    id: "throne",
    name: "Throne",
    handle: SITE_CONFIG.throneHandle,
    href: LINKS.throne,
    stepTag: "Paso 1 — Obligatorio",
    description:
      "Canal oficial de tributos (artículo inicial In1tial — 30,85 €), wishlist y pagos de sesiones reservadas.",
    ctaLabel: "Abrir Throne",
    primary: true,
  },
  {
    id: "telegram",
    name: "Telegram",
    handle: SITE_CONFIG.telegramHandle,
    href: LINKS.telegram,
    stepTag: "Paso 2 — Solo post-tributo",
    description:
      "Coordinación de customs, sesiones ya confirmadas y screening presencial. Atento a la doble j en @goddessjjuli.",
    conditionNote:
      "Requisito: enviar captura del tributo inicial «In1tial» (30,85 €) en tu primer mensaje.",
    ctaLabel: "Ir a Telegram (con comprobante)",
  },
  {
    id: "twitter",
    name: "X / Twitter",
    handle: SITE_CONFIG.handle,
    href: LINKS.twitter,
    stepTag: "Verificación y actividad",
    description:
      "Avisos diarios, aperturas de agenda y verificación oficial de enlaces.",
    ctaLabel: "Ver perfil en X",
  },
] as const;

export const FINAL_DECREE_COPY = {
  headline: "Si sabés a qué viniste, empezá por Throne o apartá tu horario.",
  supporting:
    "Tributo inicial oficial: In1tial (30,85 €). Timewasters quedan afuera desde el primer segundo.",
  ctaLabel: "Enviar In1tial (30,85 €) en Throne",
} as const;
