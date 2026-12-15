-- Custom migration: database rules that Drizzle's schema DSL cannot express.
-- Hand-written; keep it in version control with the generated migrations.
--
-- Contents
--   1. Extensions
--   2. Double-booking prevention (bookings_no_overlap)
--   3. Working-hours overlap prevention (working_hours_no_overlap)
--   4. Immutable GlowIDs
--   5. Append-only audit log
--   6. Look media must belong to the Look's owner
--   7. Trigram indexes for professional and service search

-- 1. Extensions ---------------------------------------------------------------
-- btree_gist lets a GiST index combine equality (professional_id) with range
-- overlap. pg_trgm powers substring search. Both are supported by Neon.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint

-- 2. Double-booking prevention --------------------------------------------------
-- No two bookings of the same professional may overlap while they hold the
-- calendar. Enforced by PostgreSQL itself, so it holds under concurrent
-- transactions and across backend instances: the second conflicting INSERT
-- fails with SQLSTATE 23P01 (exclusion_violation).
--   * '[)' ranges: a booking ending at 10:00 and another starting at 10:00 are
--     adjacent, not overlapping.
--   * Only pending, confirmed and completed bookings hold the calendar;
--     cancelled and no_show ones release it.
--   * Applies across locations: the key is the professional, not the location.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (
  "professional_id" WITH =,
  tstzrange("starts_at", "ends_at", '[)') WITH &&
) WHERE ("status" IN ('pending', 'confirmed', 'completed'));--> statement-breakpoint

-- 3. Working hours cannot overlap ----------------------------------------------
-- Per professional, location (NULL = all locations) and weekday. Wall-clock
-- times are mapped onto a dummy date to build a range.
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_no_overlap" EXCLUDE USING gist (
  "professional_id" WITH =,
  (coalesce("location_id", '00000000-0000-0000-0000-000000000000'::uuid)) WITH =,
  "day_of_week" WITH =,
  tsrange(date '2000-01-01' + "start_time", date '2000-01-01' + "end_time", '[)') WITH &&
);--> statement-breakpoint

-- 4. Immutable GlowIDs ---------------------------------------------------------
-- A GlowID can never change, move to another user, or be deleted (and so be
-- reissued). SQLSTATE 23001 (restrict_violation).
CREATE FUNCTION "glow_ids_protect"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'glow_ids rows cannot be deleted' USING ERRCODE = '23001';
  END IF;
  IF NEW."glow_id" IS DISTINCT FROM OLD."glow_id"
     OR NEW."user_id" IS DISTINCT FROM OLD."user_id" THEN
    RAISE EXCEPTION 'glow_ids rows are immutable' USING ERRCODE = '23001';
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "glow_ids_protect" BEFORE UPDATE OR DELETE ON "glow_ids"
  FOR EACH ROW EXECUTE FUNCTION "glow_ids_protect"();--> statement-breakpoint

-- 5. Append-only audit log -----------------------------------------------------
-- Rows can be inserted, never changed or removed, by the application role.
-- Purging for retention must be done deliberately by a database owner who drops
-- these triggers for the duration of the purge.
CREATE FUNCTION "audit_logs_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only' USING ERRCODE = '23001';
END
$$;--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_update_delete" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "audit_logs_append_only"();--> statement-breakpoint
CREATE TRIGGER "audit_logs_no_truncate" BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_append_only"();--> statement-breakpoint

-- 6. Look media ownership ------------------------------------------------------
-- A Look may only show images uploaded by the professional who owns the Look.
-- SQLSTATE 23514 (check_violation).
CREATE FUNCTION "look_media_owner_check"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "looks" l
    JOIN "professional_profiles" pp ON pp."id" = l."professional_id"
    JOIN "media_assets" m ON m."id" = NEW."media_id"
    WHERE l."id" = NEW."look_id" AND m."owner_id" = pp."user_id"
  ) THEN
    RAISE EXCEPTION 'media asset does not belong to the owner of this look'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "look_media_owner_check" BEFORE INSERT OR UPDATE ON "look_media"
  FOR EACH ROW EXECUTE FUNCTION "look_media_owner_check"();--> statement-breakpoint

-- 7. Search indexes ------------------------------------------------------------
-- Case-insensitive substring search (lower(col) LIKE '%term%') without an
-- external search engine. Partial: only rows that can appear in discovery.
CREATE INDEX "professional_profiles_display_name_trgm_idx"
  ON "professional_profiles" USING gin (lower("display_name") gin_trgm_ops)
  WHERE "is_public";--> statement-breakpoint
CREATE INDEX "professional_profiles_business_name_trgm_idx"
  ON "professional_profiles" USING gin (lower("business_name") gin_trgm_ops)
  WHERE "is_public" AND "business_name" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "services_name_trgm_idx"
  ON "services" USING gin (lower("name") gin_trgm_ops)
  WHERE "is_active";
