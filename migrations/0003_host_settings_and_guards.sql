-- ============================================================================
-- Migration 0003: Host travel/timezone settings + disable placeholder sessions
-- ============================================================================

CREATE TABLE IF NOT EXISTS host_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  host_timezone TEXT NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  host_location_label TEXT NOT NULL DEFAULT 'Argentina',
  travel_notice TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO host_settings (
  id, host_timezone, host_location_label, travel_notice, updated_at
) VALUES (
  1,
  'America/Argentina/Buenos_Aires',
  'Argentina',
  '',
  '2026-12-20T00:00:00.000Z'
);

-- Prevent placeholder seeded sessions from being publicly bookable in preview
UPDATE session_types
SET is_active = 0
WHERE throne_item_name LIKE '[COMPLETAR POR JULI:%';
