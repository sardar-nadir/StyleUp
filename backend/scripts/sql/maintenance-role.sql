-- Run once in the intended database as an authorized grants administrator.
-- Fresh-role template. Initialize the login password through the database provider's secure procedure.
BEGIN;

CREATE ROLE styleup_maintenance
  LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT
  PASSWORD NULL;

GRANT USAGE ON SCHEMA public TO styleup_maintenance;

GRANT SELECT ON public.bookings TO styleup_maintenance;
GRANT UPDATE (status, cancelled_at, cancelled_by_user_id, cancellation_reason, updated_at)
  ON public.bookings TO styleup_maintenance;
GRANT INSERT ON public.booking_status_history, public.audit_logs TO styleup_maintenance;

GRANT SELECT ON public.media_assets TO styleup_maintenance;
GRANT UPDATE (status, rejection_reason, cleanup_after, staging_bytes, reserved_bytes, updated_at)
  ON public.media_assets TO styleup_maintenance;
GRANT SELECT, INSERT ON public.media_usage_counters TO styleup_maintenance;
GRANT UPDATE (count) ON public.media_usage_counters TO styleup_maintenance;

GRANT SELECT (id, last_request), DELETE ON public.rate_limits TO styleup_maintenance;
-- PostgreSQL also requires UPDATE on a column for SELECT FOR UPDATE SKIP LOCKED.
GRANT UPDATE (last_request) ON public.rate_limits TO styleup_maintenance;

COMMIT;
