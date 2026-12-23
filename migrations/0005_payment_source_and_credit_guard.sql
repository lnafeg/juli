-- ============================================================================
-- Migration 0005: Explicit payment_source distinction (throne_webhook vs
-- manual_admin) + atomic single-use manual credit redemption guard
-- ============================================================================

ALTER TABLE bookings
  ADD COLUMN payment_source TEXT NOT NULL DEFAULT 'throne_webhook'
  CHECK (payment_source IN ('throne_webhook', 'manual_admin'));

-- Backfill existing manual bookings created with bk_man_ prefix
UPDATE bookings
SET payment_source = 'manual_admin'
WHERE id LIKE 'bk_man_%' AND throne_event_id IS NULL;

ALTER TABLE manual_payments
  ADD COLUMN redeemed_at TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_payment_source
  ON bookings(payment_source, status);
