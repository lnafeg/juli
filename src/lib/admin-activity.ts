export interface AuditLogInput {
  id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

export interface FormattedActivityItem {
  id: string;
  summary: string;
  actor: string;
  timestampLabel: string;
}

function safeParseDetails(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function formatAmount(minorRaw: unknown, currencyRaw: unknown): string | null {
  const minor = Number(minorRaw);
  if (!Number.isFinite(minor) || minor <= 0) return null;
  const currency = typeof currencyRaw === "string" && currencyRaw.trim()
    ? currencyRaw.trim().toUpperCase()
    : "EUR";
  const major = (minor / 100).toFixed(2).replace(".", ",");
  return currency === "EUR" ? `${major} €` : `${major} ${currency}`;
}

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function formatActor(email: string): string {
  const clean = (email || "").trim();
  if (!clean) return "Administración";
  const local = clean.split("@")[0] || clean;
  return local.replace(/[._-]+/g, " ");
}

/**
 * Translates internal audit log entries into plain Spanish sentences
 * without exposing raw event names, database IDs, or email addresses.
 */
export function formatActivityEntry(entry: AuditLogInput): FormattedActivityItem {
  const d = safeParseDetails(entry.details_json);
  const amountText = formatAmount(d.amountMinor, d.currency);
  const originText =
    typeof d.paymentOrigin === "string" && d.paymentOrigin.trim()
      ? ` por ${d.paymentOrigin.trim()}`
      : "";

  let summary: string;
  switch (entry.action) {
    case "create_manual_client":
    case "manual_credit_created": {
      const modeText = d.mode === "appointment" ? "con cita asignada" : "con saldo disponible";
      summary = amountText
        ? `Registró un cliente manual (${amountText}${originText}) ${modeText}.`
        : `Registró un cliente manual ${modeText}.`;
      break;
    }
    case "redeem_manual_credit":
      summary = "Aplicó el saldo de un cliente manual a una cita confirmada.";
      break;
    case "generate_claim_link":
      summary = "Generó un enlace de acceso de un solo uso para un cliente.";
      break;
    case "create_admin_invitation":
    case "admin_invitation_created":
      summary = "Creó una invitación de un solo uso para sumar a alguien al equipo.";
      break;
    case "claim_admin_invitation":
    case "admin_invitation_claimed":
      summary = "Se activó una cuenta de administradora mediante invitación.";
      break;
    case "revoke_admin_invitation":
      summary = "Anuló una invitación de administradora pendiente.";
      break;
    case "revoke_admin_account":
      summary = "Revocó el acceso de una cuenta de administradora.";
      break;
    case "notification_queued":
      summary = "Registró un aviso automático pendiente.";
      break;
    case "booking_approved":
      summary = "Aprobó una reserva manualmente.";
      break;
    case "booking_rejected":
    case "booking_cancelled":
      summary = "Canceló o rechazó una reserva.";
      break;
    case "host_settings_updated":
      summary = "Actualizó la configuración general de agenda y ubicación.";
      break;
    case "automation_test_run": {
      const ch =
        d.channel === "telegram"
          ? "Telegram"
          : d.channel === "email"
            ? "correo"
            : "la automatización";
      summary = d.ok
        ? `Probó la conexión de ${ch} (funcionando correctamente).`
        : `Probó la conexión de ${ch} (falló la verificación).`;
      break;
    }
    default:
      summary = "Realizó un cambio administrativo en el panel.";
      break;
  }

  return {
    id: entry.id,
    summary,
    actor: formatActor(entry.admin_email),
    timestampLabel: formatTimestamp(entry.created_at),
  };
}
