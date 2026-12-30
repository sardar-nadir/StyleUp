-- Check every new ID without revalidating immutable legacy IDs of length 31–32.
ALTER TABLE "glow_ids"
  DROP CONSTRAINT "glow_ids_format",
  ADD CONSTRAINT "glow_ids_format" CHECK ("glow_ids"."glow_id" ~ '^[a-z0-9][a-z0-9._-]{2,29}$') NOT VALID;
