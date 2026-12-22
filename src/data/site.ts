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
  metaTitle: "Goddess Juli (@JuliBr4tty) | SPOIL ME — Tributes y Agenda",
  metaDescription:
    "Findom argentina. Tributo inicial obligatorio In1tial (30,85 €) en Throne, contacto posterior por Telegram con comprobante y disponibilidad liberada manualmente por Juli.",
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
  locationTag: "SPOIL ME — Argentina",
  title: SITE_CONFIG.brandName,
  subtitle: "Princess is back. Tributá, cumplí y no me hagas perder el tiempo.",
  protocol:
    "Tributo inicial obligatorio: artículo «In1tial» (30,85 €) en Throne para que te tenga en cuenta. Dejá un nombre distintivo al tributar; Juli decide si hay sesión, cuánto dura y cómo sigue la atención.",
  primaryCta: "Tributar In1tial (30,85 €)",
  secondaryCta: "Ver disponibilidad manual",
} as const;

export const RULES_COPY = {
  sectionTitle: "Cómo funciona antes de escribirme",
  lead:
    "Acá no hay chamuyo ni atención gratis. Todo empieza por un tributo real en Throne y confirmación manual de Juli.",
  steps: [
    {
      title: "1. Pagá el tributo inicial «In1tial» (30,85 €) en Throne",
      detail:
        "Es el piso mínimo para que te tenga en cuenta. Dejá un nombre distintivo al tributar para que pueda reconocerte; sin tributo previo no respondo mensajes.",
    },
    {
      title: "2. Recién ahí escribime por Telegram con comprobante",
      detail:
        "Mandás captura del tributo en Throne, el nombre que dejaste y qué buscás. Trato con respeto, sin exigir ni quejarse: si escribís antes de tributar o faltás el respeto, puedo bloquearte.",
    },
    {
      title: "3. Disponibilidad liberada manualmente por Juli",
      detail:
        "Si Juli abre fechas en la agenda, elegís horario y se aparta el cupo 15 minutos con un código único. Juli revisa y confirma manualmente el comprobante/pago y la cita; no garantiza duración fija ni resultado.",
    },
  ],
  operationalTitle: "Normas y condiciones operativas",
  operationalItems: [
    {
      label: "Tributo inicial mínimo",
      value:
        "Artículo «In1tial» — 30,85 € en Throne (importe oficial; debajo se muestra el aproximado en tu moneda). Da acceso a que te tenga en cuenta; Juli decide si hay sesión, cuánto dura y si pide más tributos durante la atención.",
    },
    {
      label: "Normas básicas de trato",
      value:
        "Dejá siempre un nombre distintivo al tributar en Throne para identificarte. Respeto obligatorio, sin exigir ni quejarse. Puedo bloquear ante incumplimiento; el desbloqueo es de pago.",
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
    title: "Tributos y regalos en Throne",
    tag: "Paso 1 en Throne",
    description:
      "La puerta de entrada. Enviás el artículo «In1tial» (30,85 €) o un regalo de mi wishlist en Throne dejando un nombre distintivo para que te reconozca.",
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
    title: "Sesiones virtuales",
    tag: "Chat, llamada o videollamada",
    description:
      "Atención virtual por chat, llamada o videollamada únicamente cuando Juli libera disponibilidad o lo acuerda tras tu tributo. Sin duración fija ni precio garantizado antes de hablar; ella decide si hay sesión, cuánto dura y si pide tributos adicionales.",
    operationalDetails: [
      {
        label: "Duración y plataforma",
        value: "[COMPLETAR POR JULI: ej. 15/30/45 min por Telegram Video / Zoom / Google Meet]",
        isPlaceholder: true,
      },
      {
        label: "Disponibilidad",
        value: "No hay horario fijo: consultá únicamente las fechas que Juli libere manualmente en la agenda.",
      },
    ],
    image: MEDIA.serviceVideocalls,
    ctaLabel: "Ver fechas en la agenda",
    ctaHref: "#reservas",
    ctaExternal: false,
  },
  {
    id: "customs",
    title: "Contenido, customs y tareas",
    tag: "Pedido post-tributo",
    description:
      "Contenido, videos o customs a pedido y tareas por Telegram o DM. Se evalúan únicamente después del tributo inicial y sin resultado garantizado.",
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
    ctaLabel: "Ver pasos para coordinar",
    ctaHref: "#canales",
    ctaExternal: false,
  },
  {
    id: "presenciales",
    title: "Sesiones presenciales",
    tag: "Solo cuando Juli las anuncia",
    description:
      "Encuentros presenciales únicamente cuando Juli anuncia disponibilidad puntual y con evaluación previa. No hay agenda presencial fija ni ubicación permanente publicada.",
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
    question: "¿Cómo funciona la agenda de sesiones?",
    answer:
      "No hay horario fijo: solo se muestran las fechas que Juli libera manualmente. Si hay una franja disponible, el sitio aparta el lugar 15 minutos con un código único (GJ-XXXXXXXX); enviás el regalo correspondiente en Throne dejando ese código y Juli confirma manualmente el comprobante/pago y la cita.",
  },
  {
    question: "¿Qué pasa si me olvido de pegar el código en Throne?",
    answer:
      "La compra nunca se confirma a ciegas por el importe. Queda pendiente de revisión manual para que Juli la verifique y decida desde su panel.",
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
      "Coordinación de contenido, customs, tareas y sesiones ya acordadas. Atento a la doble j en @goddessjjuli.",
    conditionNote:
      "Requisito: enviar captura del tributo inicial «In1tial» (30,85 €) y el nombre distintivo que dejaste en Throne.",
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
