-- ============================================================================
-- Migration 0008: Per-date timezone and location label on date_exceptions
-- Allows Juli to release specific dates with their own timezone/zone label
-- (e.g. Argentina one day, España another) without changing global defaults.
-- ============================================================================

ALTER TABLE date_exceptions ADD COLUMN host_timezone TEXT;
ALTER TABLE date_exceptions ADD COLUMN host_location_label TEXT;
