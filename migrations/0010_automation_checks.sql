-- ============================================================================
-- Migration 0010: Safe automation connectivity checks
-- Stores ONLY channel verification status, timestamp, and safe error code.
-- Never stores tokens, API keys, chat IDs, or fake bookings.
-- ============================================================================

CREATE TABLE IF NOT EXISTS automation_checks (
  channel TEXT PRIMARY KEY CHECK (channel IN ('telegram', 'email', 'throne')),
  status TEXT NOT NULL CHECK (status IN ('ok', 'failed')),
  last_tested_at TEXT NOT NULL,
  last_error_code TEXT
);
