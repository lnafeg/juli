import { DEFAULT_HOST_TIMEZONE } from "./timezone";
import type { DbLike, HostSettingsRecord } from "./types";

export function isPlaceholderThroneItem(itemName: string | null | undefined): boolean {
  return !itemName || itemName.trim().length === 0 || itemName.includes("[COMPLETAR POR JULI:");
}

export function formatMinorAmount(amountMinor: number, currency: string): string {
  const major = (amountMinor / 100).toFixed(2);
  const clean = major.endsWith(".00") ? major.slice(0, -3) : major;
  return currency.toUpperCase() === "EUR" ? `${clean} €` : `${clean} ${currency.toUpperCase()}`;
}

export async function readHostSettings(db: DbLike): Promise<{
  hostTimezone: string;
  hostLocationLabel: string;
  travelNotice: string;
  weeklyTemplatesEnabled: boolean;
}> {
  try {
    const row = await db
      .prepare("SELECT * FROM host_settings WHERE id = 1")
      .first<HostSettingsRecord>();
    if (row) {
      return {
        hostTimezone: row.host_timezone || DEFAULT_HOST_TIMEZONE,
        hostLocationLabel: row.host_location_label || "Argentina",
        travelNotice: row.travel_notice || "",
        weeklyTemplatesEnabled: Number(row.weekly_templates_enabled ?? 0) === 1,
      };
    }
  } catch {
    // Fallback cleanly if host_settings table is not yet migrated
  }
  return {
    hostTimezone: DEFAULT_HOST_TIMEZONE,
    hostLocationLabel: "Argentina",
    travelNotice: "",
    weeklyTemplatesEnabled: false,
  };
}
