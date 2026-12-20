-- ============================================================================
-- Migration 0007: Enforce at most one active owner account for bootstrap guard
-- ============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_single_active_owner
ON admin_accounts(role)
WHERE role = 'owner' AND revoked_at IS NULL;
