CREATE TABLE "media_usage_counters" (
	"key" text PRIMARY KEY NOT NULL,
	"count" bigint NOT NULL,
	CONSTRAINT "media_usage_counters_positive" CHECK ("media_usage_counters"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "purpose" text;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "upload_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "cleanup_after" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "staging_bytes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "reserved_bytes" bigint;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "verification_attempted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "media_assets_cleanup_idx" ON "media_assets" USING btree ("cleanup_after","id") WHERE "media_assets"."cleanup_after" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_reservation_valid" CHECK (("media_assets"."purpose" IS NULL AND "media_assets"."upload_expires_at" IS NULL AND "media_assets"."reserved_bytes" IS NULL AND "media_assets"."cleanup_after" IS NULL AND "media_assets"."staging_bytes" = 0)
        OR ("media_assets"."purpose" IS NOT NULL AND "media_assets"."purpose" IN ('portfolio', 'appointment_reference')
          AND ("media_assets"."purpose" <> 'appointment_reference' OR "media_assets"."visibility" = 'private')
          AND "media_assets"."upload_expires_at" IS NOT NULL AND "media_assets"."reserved_bytes" IS NOT NULL
          AND "media_assets"."reserved_bytes" >= "media_assets"."staging_bytes" AND "media_assets"."staging_bytes" >= 0
          AND ("media_assets"."staging_bytes" = 0 OR "media_assets"."cleanup_after" IS NOT NULL)));