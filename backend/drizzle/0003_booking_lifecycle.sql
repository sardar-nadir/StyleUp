ALTER TABLE "bookings" ADD COLUMN "location_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "request_fingerprint" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "pending_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "booking_references_media_idx" ON "booking_references" USING btree ("media_id");--> statement-breakpoint
CREATE INDEX "bookings_pending_expiry_idx" ON "bookings" USING btree ("pending_expires_at","id") WHERE "bookings"."status" = 'pending';