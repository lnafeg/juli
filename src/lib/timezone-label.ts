const FRIENDLY_TZ_MAP: Record<string, string> = {
  "America/Argentina/Buenos_Aires": "Buenos Aires (Argentina)",
  "America/Buenos_Aires": "Buenos Aires (Argentina)",
  "America/Argentina/Cordoba": "Córdoba (Argentina)",
  "America/Argentina/Mendoza": "Mendoza (Argentina)",
  "America/Montevideo": "Montevideo (Uruguay)",
  "America/Santiago": "Santiago (Chile)",
  "America/Bogota": "Bogotá (Colombia)",
  "America/Lima": "Lima (Perú)",
  "America/Mexico_City": "Ciudad de México (México)",
  "America/Sao_Paulo": "São Paulo (Brasil)",
  "America/New_York": "Nueva York (EE. UU. Este)",
  "America/Chicago": "Chicago (EE. UU. Centro)",
  "America/Denver": "Denver (EE. UU. Montaña)",
  "America/Los_Angeles": "Los Ángeles (EE. UU. Oeste)",
  "America/Toronto": "Toronto (Canadá)",
  "Europe/Madrid": "Madrid (España)",
  "Atlantic/Canary": "Canarias (España)",
  "Europe/London": "Londres (Reino Unido)",
  "Europe/Paris": "París (Francia)",
  "Europe/Berlin": "Berlín (Alemania)",
  "Europe/Rome": "Roma (Italia)",
  "Europe/Zurich": "Zúrich (Suiza)",
  "Europe/Lisbon": "Lisboa (Portugal)",
  "Australia/Sydney": "Sídney (Australia)",
  UTC: "Hora universal (UTC)",
};

export function formatFriendlyTimezone(tz: string | null | undefined): string {
  if (!tz) return "Buenos Aires (Argentina)";
  const clean = tz.trim();
  if (FRIENDLY_TZ_MAP[clean]) return FRIENDLY_TZ_MAP[clean];
  const parts = clean.split("/");
  const city = (parts[parts.length - 1] || clean).replace(/_/g, " ");
  return city;
}
