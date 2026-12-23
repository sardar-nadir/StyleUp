CREATE TABLE "client_worlds" (
	"client_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_worlds_pkey" PRIMARY KEY("client_id","world_id")
);
--> statement-breakpoint
ALTER TABLE "media_assets" DROP CONSTRAINT "media_assets_reservation_valid";--> statement-breakpoint
ALTER TABLE "client_worlds" ADD CONSTRAINT "client_worlds_client_id_client_profiles_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_worlds" ADD CONSTRAINT "client_worlds_world_id_beauty_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."beauty_worlds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_reservation_valid" CHECK (("media_assets"."purpose" IS NULL AND "media_assets"."upload_expires_at" IS NULL AND "media_assets"."reserved_bytes" IS NULL AND "media_assets"."cleanup_after" IS NULL AND "media_assets"."staging_bytes" = 0)
        OR ("media_assets"."purpose" IS NOT NULL AND "media_assets"."purpose" IN ('portfolio', 'appointment_reference', 'profile_photo')
          AND ("media_assets"."purpose" NOT IN ('appointment_reference', 'profile_photo') OR "media_assets"."visibility" = 'private')
          AND "media_assets"."upload_expires_at" IS NOT NULL AND "media_assets"."reserved_bytes" IS NOT NULL
          AND "media_assets"."reserved_bytes" >= "media_assets"."staging_bytes" AND "media_assets"."staging_bytes" >= 0
          AND ("media_assets"."staging_bytes" = 0 OR "media_assets"."cleanup_after" IS NOT NULL)));