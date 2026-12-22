const FRIENDLY_TZ_MAP: Record<string, string> = {
  "America/Argentina/Buenos_Aires": "Argentina · Buenos Aires",
  "America/Buenos_Aires": "Argentina · Buenos Aires",
  "America/Argentina/Cordoba": "Argentina · Córdoba",
  "America/Argentina/Mendoza": "Argentina · Mendoza",
  "America/Argentina/Rosario": "Argentina · Rosario",
  "America/Montevideo": "Uruguay · Montevideo",
  "America/Santiago": "Chile · Santiago",
  "America/Bogota": "Colombia · Bogotá",
  "America/Lima": "Perú · Lima",
  "America/Mexico_City": "México · Ciudad de México",
  "America/Sao_Paulo": "Brasil · São Paulo",
  "America/Caracas": "Venezuela · Caracas",
  "America/Guayaquil": "Ecuador · Guayaquil",
  "America/Asuncion": "Paraguay · Asunción",
  "America/La_Paz": "Bolivia · La Paz",
  "America/New_York": "EE. UU. Este · Nueva York / Miami",
  "America/Chicago": "EE. UU. Centro · Chicago",
  "America/Denver": "EE. UU. Montaña · Denver",
  "America/Los_Angeles": "EE. UU. Oeste · Los Ángeles",
  "America/Toronto": "Canadá · Toronto",
  "Europe/Madrid": "España · Madrid",
  "Atlantic/Canary": "España · Canarias",
  "Europe/London": "Reino Unido · Londres",
  "Europe/Paris": "Francia · París",
  "Europe/Berlin": "Alemania · Berlín",
  "Europe/Rome": "Italia · Roma",
  "Europe/Amsterdam": "Países Bajos · Ámsterdam",
  "Europe/Brussels": "Bélgica · Bruselas",
  "Europe/Zurich": "Suiza · Zúrich",
  "Europe/Lisbon": "Portugal · Lisboa",
  "Europe/Dublin": "Irlanda · Dublín",
  "Europe/Vienna": "Austria · Viena",
  "Europe/Stockholm": "Suecia · Estocolmo",
  "Europe/Warsaw": "Polonia · Varsovia",
  "Europe/Athens": "Grecia · Atenas",
  "Australia/Sydney": "Australia · Sídney",
  "Asia/Tokyo": "Japón · Tokio",
  "Asia/Dubai": "Emiratos · Dubái",
  UTC: "Hora universal (UTC)",
};

const REGION_SPANISH: Record<string, string> = {
  America: "América",
  Europe: "Europa",
  Asia: "Asia",
  Africa: "África",
  Australia: "Australia",
  Pacific: "Pacífico",
  Atlantic: "Atlántico",
  Indian: "Índico",
};

export const SHORT_TZ_LABELS: Record<string, string> = {
  "America/Argentina/Buenos_Aires": "Argentina",
  "America/Buenos_Aires": "Argentina",
  "America/Montevideo": "Uruguay",
  "America/Santiago": "Chile",
  "America/Bogota": "Colombia",
  "America/Lima": "Perú",
  "America/Mexico_City": "México",
  "America/Sao_Paulo": "Brasil",
  "America/New_York": "EE. UU. Este",
  "America/Chicago": "EE. UU. Centro",
  "America/Los_Angeles": "EE. UU. Oeste",
  "Europe/Madrid": "España",
  "Atlantic/Canary": "Canarias",
  "Europe/London": "Reino Unido",
  "Europe/Paris": "Francia",
  "Europe/Berlin": "Alemania",
  "Europe/Rome": "Italia",
  "Europe/Lisbon": "Portugal",
  UTC: "UTC",
};

export function formatFriendlyTimezone(tz: string | null | undefined): string {
  if (!tz) return "Argentina · Buenos Aires";
  const clean = tz.trim();
  if (FRIENDLY_TZ_MAP[clean]) return FRIENDLY_TZ_MAP[clean];
  const parts = clean.split("/");
  const region = REGION_SPANISH[parts[0]] || parts[0];
  const city = (parts[parts.length - 1] || clean).replace(/_/g, " ");
  return parts.length > 1 ? `${region} · ${city}` : city;
}

export function formatShortZoneLabel(tz: string | null | undefined): string {
  if (!tz) return "Argentina";
  const clean = tz.trim();
  if (SHORT_TZ_LABELS[clean]) return SHORT_TZ_LABELS[clean];
  const parts = clean.split("/");
  return (parts[parts.length - 1] || clean).replace(/_/g, " ");
}
