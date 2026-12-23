-- ============================================================================
-- Migration 0011: Track whether a registered client has already paid In1tial
-- so returning clients do not have to pay it again on open dates.
-- ============================================================================

ALTER TABLE users ADD COLUMN initial_paid_at TEXT;
ALTER TABLE users ADD COLUMN initial_paid_note TEXT NOT NULL DEFAULT '';
