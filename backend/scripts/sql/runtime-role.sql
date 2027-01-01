-- StyleUp runtime database role (least privilege).
--
-- STATUS: Grants through client onboarding (migration 0006) were applied to
-- Neon with the owner's approval. Applying future changes to Neon requires
-- explicit approval. Re-running this file resets the
-- group role's grants to exactly what is below.
--
-- The runtime role can only do what the running API needs.
-- Migrations and seeds keep using the
-- owner (DATABASE_MIGRATION_URL); the app uses a LOGIN role that is a member of
-- this group (DATABASE_URL).
--
-- Usage (run as the database owner; safe to re-run, it is idempotent). Run it
-- as one transaction, so a failure cannot leave the grants half revoked:
--   psql "$DATABASE_MIGRATION_URL" -1 -v ON_ERROR_STOP=1 -f scripts/sql/runtime-role.sql
-- The login role is created once, outside this file, with a generated password
-- (never written to the repository), as a member of this group:
--   CREATE ROLE styleup_app LOGIN INHERIT PASSWORD '<generated>' IN ROLE styleup_runtime;
-- Rotate with: ALTER ROLE styleup_app PASSWORD '<new>';  then update DATABASE_URL.
-- DATABASE_URL (runtime) uses styleup_app; DATABASE_MIGRATION_URL keeps the owner.
--
-- Each phase that adds tables the API touches appends its grants HERE, in the
-- same PR as the module. A table with no grant is unreachable by the app, which
-- is the safe default.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'styleup_runtime') THEN
    CREATE ROLE styleup_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
END $$;

-- Start from nothing, then grant exactly what is needed (idempotent).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM styleup_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM styleup_runtime;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM styleup_runtime;
REVOKE CREATE ON SCHEMA public FROM styleup_runtime;
GRANT USAGE ON SCHEMA public TO styleup_runtime;

-- The migration bookkeeping schema is not the application's business.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA drizzle FROM styleup_runtime';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA drizzle FROM styleup_runtime';
  END IF;
END $$;

-- ── Better Auth ─────────────────────────────────────────────────────────────
-- Accounts are disabled, never deleted: no DELETE on users.
GRANT SELECT, INSERT, UPDATE ON users TO styleup_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions TO styleup_runtime;      -- revocation, expiry, logout
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts TO styleup_runtime;      -- password hashes, social links
GRANT SELECT, INSERT, UPDATE, DELETE ON verifications TO styleup_runtime; -- single-use tokens
GRANT SELECT, INSERT, UPDATE, DELETE ON rate_limits TO styleup_runtime;   -- shared limiter, pruning

-- ── Identity and profiles (Phase 02) ────────────────────────────────────────
GRANT SELECT, INSERT ON glow_ids TO styleup_runtime;                      -- immutable; the trigger forbids change
GRANT SELECT, INSERT, UPDATE ON client_profiles TO styleup_runtime;
GRANT SELECT, INSERT, UPDATE ON professional_profiles TO styleup_runtime;
GRANT SELECT ON beauty_worlds TO styleup_runtime; -- read-only; seeds run as the owner
-- Waitlist (Phase 03A): join and withdraw; entries are never edited.
GRANT SELECT, INSERT, DELETE ON world_waitlist TO styleup_runtime;
GRANT SELECT, INSERT ON world_waitlist_emails TO styleup_runtime;
-- Phase 03B: manage memberships and locations. Location rows retain history.
GRANT SELECT, INSERT, DELETE ON professional_worlds TO styleup_runtime;
-- Client onboarding: the worlds a client follows (replaced as a set).
GRANT SELECT, INSERT, DELETE ON client_worlds TO styleup_runtime;
GRANT SELECT, INSERT, UPDATE ON professional_locations TO styleup_runtime;
-- Phase 03C and 03D: services retain references. Schedule rules are replaceable.
GRANT SELECT, INSERT, UPDATE ON services TO styleup_runtime;
GRANT SELECT, INSERT, DELETE ON working_hours TO styleup_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON availability_exceptions TO styleup_runtime;
-- Phase 04A: keep media rows for references and cleanup reconciliation.
GRANT SELECT, INSERT, UPDATE ON media_assets TO styleup_runtime;
GRANT SELECT, INSERT, UPDATE ON media_usage_counters TO styleup_runtime;
-- Phase 04B: archive Looks and replace association rows.
GRANT SELECT, INSERT, UPDATE ON looks TO styleup_runtime;
GRANT SELECT, INSERT, DELETE ON look_media, look_services TO styleup_runtime;
-- Phase 05: preserve appointment snapshots and append-only history.
GRANT SELECT, INSERT ON bookings, booking_references, booking_status_history TO styleup_runtime;
GRANT UPDATE (status, cancelled_at, cancelled_by_user_id, cancellation_reason, updated_at)
  ON bookings TO styleup_runtime;

-- ── Audit ───────────────────────────────────────────────────────────────────
-- Append-only (also enforced by triggers, which the owner could drop; this
-- grant is what stops the application from doing so).
GRANT SELECT, INSERT ON audit_logs TO styleup_runtime;
GRANT SELECT, INSERT ON contact_messages, notifications, notification_recipients TO styleup_runtime;
