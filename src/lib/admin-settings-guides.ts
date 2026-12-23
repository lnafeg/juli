export interface SettingsVarSpec {
  name: string;
  label: string;
  secret: boolean;
  note: string;
}

export interface SettingsEndpointSpec {
  label: string;
  valueFromHost: (siteUrl: string) => string;
}

export interface IntegrationGuide {
  id: "throne" | "telegram" | "email" | "domain" | "security";
  title: string;
  summary: string;
  badgeChannel?: "throne" | "telegram" | "email";
  vars: readonly SettingsVarSpec[];
  endpoints?: readonly SettingsEndpointSpec[];
  steps: readonly string[];
  warning?: string;
}

export const INTEGRATION_GUIDES: readonly IntegrationGuide[] = [
  {
    id: "throne",
    title: "Throne automático (pagos y reservas)",
    summary:
      "Confirma las reservas automáticamente cuando llega el regalo con el código exacto, el artículo correcto y el monto esperado.",
    badgeChannel: "throne",
    vars: [
      {
        name: "THRONE_PUBLIC_KEY_HEX",
        label: "Clave pública Ed25519 (64 caracteres hex)",
        secret: true,
        note: "Sirve para verificar que el aviso viene realmente de Throne.",
      },
    ],
    endpoints: [
      {
        label: "URL del Webhook para pegar en Throne",
        valueFromHost: (siteUrl) => `${siteUrl}/api/webhooks/throne`,
      },
    ],
    steps: [
      "Entrá a tu cuenta de Throne → configuración de creador / Webhooks.",
      "Pegá la URL del Webhook que aparece arriba y guardá el endpoint.",
      "Copiá la clave pública Ed25519 (64 caracteres hexadecimales) que te entrega Throne.",
      "Entrá a Cloudflare Pages → proyecto goddess-juli → Settings → Environment variables → Production.",
      "Creá la variable THRONE_PUBLIC_KEY_HEX como Secret (Encrypt), pegá la clave y guardá.",
      "Redeployá el sitio desde Deployments y hacé una compra de prueba con código y otra sin código para comprobar que funciona.",
    ],
    warning:
      "Mientras esta clave no esté cargada y probada, los pagos y comprobantes se confirman desde Reservas.",
  },
  {
    id: "telegram",
    title: "Avisos por Telegram",
    summary:
      "Te manda un mensaje cada vez que entra una reserva confirmada, un pago para revisar o una invitación activada.",
    badgeChannel: "telegram",
    vars: [
      {
        name: "TELEGRAM_BOT_TOKEN",
        label: "Token del bot",
        secret: true,
        note: "Lo entrega @BotFather al crear tu bot.",
      },
      {
        name: "TELEGRAM_ADMIN_CHAT_ID",
        label: "ID de tu chat o grupo",
        secret: true,
        note: "Número del chat donde querés recibir los avisos.",
      },
    ],
    steps: [
      "Abrí Telegram y buscá @BotFather.",
      "Enviá /newbot, elegí nombre y usuario terminado en bot, y copiá el token que te devuelve.",
      "Abrí tu bot nuevo y mandale cualquier mensaje (por ejemplo, «hola»).",
      "Para sacar tu Chat ID: escribile a @userinfobot (o abrí en tu navegador api.telegram.org/bot<TU_TOKEN>/getUpdates y copiá el número de \"chat\":{\"id\":...}).",
      "En Cloudflare Pages → goddess-juli → Settings → Environment variables → Production, agregá TELEGRAM_BOT_TOKEN y TELEGRAM_ADMIN_CHAT_ID como Secret.",
      "Redeployá producción y volvé acá para tocar «Probar Telegram».",
    ],
  },
  {
    id: "email",
    title: "Correo automático (Resend)",
    summary:
      "Envía enlaces de acceso a clientes y avisos por correo. Requiere tener un dominio propio verificado.",
    badgeChannel: "email",
    vars: [
      {
        name: "RESEND_API_KEY",
        label: "API Key de Resend",
        secret: true,
        note: "Clave con permiso de envío en tu cuenta de Resend.",
      },
      {
        name: "RESEND_FROM_EMAIL",
        label: "Remitente verificado",
        secret: false,
        note: "Ejemplo: Goddess Juli <no-reply@tudominio.com>",
      },
    ],
    steps: [
      "Conectá un dominio propio (por ejemplo, tudominio.com) en el bloque «Dominio propio» de abajo.",
      "Creá una cuenta en resend.com → Domains → Add Domain y agregá tu dominio.",
      "Copiá los registros DNS (TXT / MX / DKIM) que te muestra Resend y pegalos en el DNS de Cloudflare.",
      "Cuando el dominio aparezca como Verified en Resend, andá a API Keys → Create API Key.",
      "En Cloudflare Pages → Production, cargá RESEND_API_KEY como Secret y RESEND_FROM_EMAIL con tu correo verificado.",
      "Redeployá producción y tocá «Probar correo» acá arriba.",
    ],
    warning:
      "Sin dominio propio no hace falta configurarlo: el acceso funciona con Google y con enlaces de un solo uso generados desde el panel.",
  },
  {
    id: "domain",
    title: "Dominio propio",
    summary:
      "Cambia la dirección pública de goddess-juli.pages.dev a tu propio dominio y habilita el correo verificado.",
    vars: [
      {
        name: "SITE_URL",
        label: "URL principal del servidor",
        secret: false,
        note: "Ejemplo: https://tudominio.com",
      },
      {
        name: "NEXT_PUBLIC_SITE_URL",
        label: "URL pública del sitio",
        secret: false,
        note: "Mismo valor que SITE_URL, sin barra al final.",
      },
    ],
    endpoints: [
      {
        label: "URL actual del sitio",
        valueFromHost: (siteUrl) => siteUrl,
      },
    ],
    steps: [
      "Comprá tu dominio (en Cloudflare Registrar o cualquier registrador y apuntá DNS a Cloudflare).",
      "En Cloudflare Pages → goddess-juli → Custom domains → Set up a custom domain.",
      "Actualizá SITE_URL y NEXT_PUBLIC_SITE_URL en Production con https://tudominio.com.",
      "Agregá el nuevo dominio en los orígenes autorizados de Google Cloud OAuth y en el hostname del widget de Turnstile.",
      "Si usás webhook de Throne, actualizá también la URL del webhook en Throne.",
      "Redeployá producción para que todo tome la nueva dirección.",
    ],
  },
  {
    id: "security",
    title: "Acceso con Google y protección anti-bot",
    summary:
      "Variables base que protegen el inicio de sesión del panel, el formulario de agenda y las cuentas.",
    vars: [
      {
        name: "GOOGLE_OAUTH_CLIENT_ID",
        label: "Client ID de Google OAuth",
        secret: false,
        note: "Permite iniciar sesión en el panel con «Continuar con Google».",
      },
      {
        name: "TURNSTILE_SECRET_KEY",
        label: "Clave secreta de Turnstile",
        secret: true,
        note: "Verificación invisible anti-bot en servidor (va junto a NEXT_PUBLIC_TURNSTILE_SITE_KEY).",
      },
      {
        name: "OWNER_ADMIN_EMAIL",
        label: "Correo principal de administración",
        secret: false,
        note: "Se usa solo en la configuración inicial de acceso.",
      },
      {
        name: "ALLOW_DEV_ADMIN_BYPASS",
        label: "Bypass local de pruebas",
        secret: false,
        note: "En producción debe permanecer siempre en false.",
      },
    ],
    endpoints: [
      {
        label: "Origen autorizado para Google OAuth y Turnstile",
        valueFromHost: (siteUrl) => siteUrl,
      },
    ],
    steps: [
      "Google OAuth: entrá a console.cloud.google.com → APIs & Services → Credentials → tu OAuth 2.0 Client ID.",
      "En Authorized JavaScript origins verificá que esté pegada exactamente la URL de arriba (sin barra final).",
      "Turnstile: entrá a Cloudflare → Turnstile → tu widget de producción y confirmá que el dominio esté permitido.",
      "Cualquier cambio de variable en Cloudflare Pages → Settings → Environment variables → Production requiere redeployar el sitio.",
    ],
  },
];
