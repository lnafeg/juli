-- ============================================================================
-- Migration 0001: Core booking, Throne webhook, account, outbox & security schema
-- Database: Cloudflare D1 (SQLite)
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Session types & assigned Throne items
CREATE TABLE IF NOT EXISTS session_types (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5 AND duration_minutes <= 480),
  buffer_minutes INTEGER NOT NULL DEFAULT 15 CHECK (buffer_minutes >= 0 AND buffer_minutes <= 180),
  min_notice_hours INTEGER NOT NULL DEFAULT 2 CHECK (min_notice_hours >= 0 AND min_notice_hours <= 336),
  default_capacity INTEGER NOT NULL DEFAULT 1 CHECK (default_capacity >= 1 AND default_capacity <= 50),
  throne_item_name TEXT NOT NULL,
  throne_item_url TEXT NOT NULL,
  expected_amount_minor INTEGER NOT NULL CHECK (expected_amount_minor > 0),
  expected_currency TEXT NOT NULL DEFAULT 'EUR',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Weekly availability templates (times in Argentina time: America/Argentina/Buenos_Aires, UTC-3)
CREATE TABLE IF NOT EXISTS weekly_templates (
  id TEXT PRIMARY KEY,
  session_type_id TEXT NOT NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time_ar TEXT NOT NULL,
  end_time_ar TEXT NOT NULL,
  capacity_override INTEGER CHECK (capacity_override IS NULL OR (capacity_override >= 1 AND capacity_override <= 50)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_type_id) REFERENCES session_types(id) ON DELETE CASCADE
);

-- 3. Date-specific exceptions (close a date or override hours/capacity)
CREATE TABLE IF NOT EXISTS date_exceptions (
  id TEXT PRIMARY KEY,
  session_type_id TEXT,
  date_ar TEXT NOT NULL,
  is_closed INTEGER NOT NULL DEFAULT 1 CHECK (is_closed IN (0, 1)),
  start_time_ar TEXT,
  end_time_ar TEXT,
  capacity_override INTEGER CHECK (capacity_override IS NULL OR (capacity_override >= 1 AND capacity_override <= 50)),
  reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_type_id) REFERENCES session_types(id) ON DELETE CASCADE
);

-- 4. Minimal post-payment user accounts (NO payment data, NO documents)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  alias TEXT NOT NULL,
  email TEXT UNIQUE,
  telegram_handle TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  limits_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 5. Bookings (strict states & hashed single-use reservation codes)
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  session_type_id TEXT NOT NULL,
  slot_start_utc TEXT NOT NULL,
  slot_end_utc TEXT NOT NULL,
  slot_date_ar TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('held', 'confirmed', 'expired', 'cancelled', 'completed', 'no_show', 'manual_review')
  ),
  code_hash TEXT UNIQUE,
  code_hint TEXT,
  status_token_hash TEXT NOT NULL,
  hold_expires_at TEXT NOT NULL,
  expected_item_name TEXT NOT NULL,
  expected_throne_url TEXT NOT NULL,
  expected_amount_minor INTEGER NOT NULL,
  expected_currency TEXT NOT NULL,
  visitor_timezone TEXT NOT NULL DEFAULT 'UTC',
  throne_event_id TEXT,
  throne_gifter_username TEXT,
  matched_amount_minor INTEGER,
  matched_currency TEXT,
  manual_review_reason TEXT,
  user_id TEXT,
  confirmed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (session_type_id) REFERENCES session_types(id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 6. Throne webhook events (strict idempotency by event_id + manual review audit trail)
CREATE TABLE IF NOT EXISTS throne_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  signature_timestamp INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  processing_status TEXT NOT NULL CHECK (
    processing_status IN ('confirmed', 'manual_review', 'ignored')
  ),
  booking_id TEXT,
  reason TEXT,
  received_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL
);

-- 7. Single-use magic link tokens (hashed only, expiring)
CREATE TABLE IF NOT EXISTS magic_link_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  booking_id TEXT NOT NULL,
  user_id TEXT,
  email TEXT NOT NULL,
  pending_alias TEXT,
  pending_telegram TEXT,
  pending_timezone TEXT,
  pending_limits_notes TEXT,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 8. Authenticated sessions (cookie token stored strictly as SHA-256 hash)
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 9. WebAuthn Passkeys
CREATE TABLE IF NOT EXISTS webauthn_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  credential_id TEXT NOT NULL UNIQUE,
  public_key_jwk TEXT NOT NULL,
  algorithm TEXT NOT NULL DEFAULT 'ES256',
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
  id TEXT PRIMARY KEY,
  challenge_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login')),
  booking_id TEXT,
  user_id TEXT,
  pending_profile_json TEXT,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 10. Notification Outbox (Telegram admin alerts & Resend magic links with retries)
CREATE TABLE IF NOT EXISTS notification_outbox (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('telegram_admin', 'email_magic_link')),
  event_key TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TEXT NOT NULL,
  last_error TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);

-- 11. D1-backed rate limiting buckets
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_reset_at INTEGER NOT NULL
);

-- Performance & integrity indexes
CREATE INDEX IF NOT EXISTS idx_bookings_slot_lookup
  ON bookings(session_type_id, slot_start_utc, status, hold_expires_at);
CREATE INDEX IF NOT EXISTS idx_bookings_status_date
  ON bookings(status, slot_date_ar);
CREATE INDEX IF NOT EXISTS idx_bookings_user
  ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_templates_type_day
  ON weekly_templates(session_type_id, day_of_week, is_active);
CREATE INDEX IF NOT EXISTS idx_exceptions_date
  ON date_exceptions(date_ar, session_type_id);
CREATE INDEX IF NOT EXISTS idx_outbox_pending
  ON notification_outbox(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_webhook_status
  ON throne_webhook_events(processing_status, received_at);
