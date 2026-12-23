-- ============================================================================
-- Migration 0006: One-time admin invitations, admin accounts, revocable admin
-- sessions, and email verification tokens
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
  auth_method TEXT NOT NULL CHECK (auth_method IN ('google', 'password', 'owner_bootstrap')),
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  email_verified_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_invitations (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  expires_at TEXT NOT NULL,
  claimed_at TEXT,
  claimed_by_admin_id TEXT,
  claimed_email TEXT,
  revoked_at TEXT,
  created_by_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (claimed_by_admin_id) REFERENCES admin_accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  admin_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES admin_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_email_verifications (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  admin_id TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (admin_id) REFERENCES admin_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_invitations_expires ON admin_invitations(expires_at, claimed_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_admin_email_verif_admin ON admin_email_verifications(admin_id, expires_at);
