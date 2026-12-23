export interface IntegrationGuide {
  id: "throne" | "telegram" | "email";
  title: string;
  summary: string;
  webhookHint?: string;
}

export const INTEGRATION_GUIDES: readonly IntegrationGuide[] = [
  {
    id: "throne",
    title: "Throne automático",
    summary: "Confirma tus reservas solas cuando el pago trae el código exacto.",
    webhookHint: "Pegala en Throne → Webhooks",
  },
  {
    id: "telegram",
    title: "Avisos por Telegram (opcional)",
    summary: "Te avisa cuando entra una reserva o un pago para revisar.",
  },
  {
    id: "email",
    title: "Correo automático",
    summary: "Por ahora no está conectado (sin acceso por correo).",
  },
];
