-- ============================================================================
-- Migration 0009: Admin UX remediation & safety guards
-- - Master toggle for weekly recurring templates (OFF by default so seeded
--   templates never publish accidentally)
-- - Per-session Throne tribute toggle (allows sessions without Throne item)
-- - Payment origin field on manual_payments for clear admin provenance
-- ============================================================================

ALTER TABLE host_settings
  ADD COLUMN weekly_templates_enabled INTEGER NOT NULL DEFAULT 0
  CHECK (weekly_templates_enabled IN (0, 1));

ALTER TABLE session_types
  ADD COLUMN require_throne_tribute INTEGER NOT NULL DEFAULT 1
  CHECK (require_throne_tribute IN (0, 1));

ALTER TABLE manual_payments
  ADD COLUMN payment_origin TEXT NOT NULL DEFAULT '';
