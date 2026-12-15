CREATE TYPE "public"."availability_exception_type" AS ENUM('unavailable', 'available');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('pending', 'confirmed', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TYPE "public"."look_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."look_visibility" AS ENUM('public', 'unlisted');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('image', 'video');--> statement-breakpoint
CREATE TYPE "public"."media_status" AS ENUM('pending', 'verified', 'rejected', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."media_visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('CLIENT', 'PROFESSIONAL', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."waitlist_participant_type" AS ENUM('client', 'professional');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_provider_account_key" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limits_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" uuid NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'CLIENT' NOT NULL,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"disabled_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_disabled_consistency" CHECK (("users"."status" = 'disabled') = ("users"."disabled_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" "media_kind" DEFAULT 'image' NOT NULL,
	"status" "media_status" DEFAULT 'pending' NOT NULL,
	"visibility" "media_visibility" DEFAULT 'private' NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"width" integer,
	"height" integer,
	"checksum_sha256" text,
	"rejection_reason" text,
	"verified_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_storageKey_unique" UNIQUE("storage_key"),
	CONSTRAINT "media_assets_mvp_images_only" CHECK ("media_assets"."kind" = 'image' and "media_assets"."mime_type" in ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "media_assets_size_valid" CHECK ("media_assets"."size_bytes" > 0 and "media_assets"."size_bytes" <= 104857600),
	CONSTRAINT "media_assets_dimensions_valid" CHECK (("media_assets"."width" is null or "media_assets"."width" > 0) and ("media_assets"."height" is null or "media_assets"."height" > 0)),
	CONSTRAINT "media_assets_checksum_format" CHECK ("media_assets"."checksum_sha256" is null or "media_assets"."checksum_sha256" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "media_assets_lifecycle_consistency" CHECK (("media_assets"."status" <> 'verified' or "media_assets"."verified_at" is not null) and (("media_assets"."status" = 'deleted') = ("media_assets"."deleted_at" is not null)))
);
--> statement-breakpoint
CREATE TABLE "client_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"bio" text,
	"city" text,
	"avatar_media_id" uuid,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_profiles_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "client_profiles_display_name_length" CHECK (char_length("client_profiles"."display_name") between 1 and 80),
	CONSTRAINT "client_profiles_bio_length" CHECK ("client_profiles"."bio" is null or char_length("client_profiles"."bio") <= 500)
);
--> statement-breakpoint
CREATE TABLE "glow_ids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"glow_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "glow_ids_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "glow_ids_glowId_unique" UNIQUE("glow_id"),
	CONSTRAINT "glow_ids_format" CHECK ("glow_ids"."glow_id" ~ '^[a-z0-9][a-z0-9_-]{3,31}$')
);
--> statement-breakpoint
CREATE TABLE "professional_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"display_name" text NOT NULL,
	"bio" text,
	"business_name" text,
	"website_url" text,
	"timezone" text NOT NULL,
	"avatar_media_id" uuid,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "professional_profiles_userId_unique" UNIQUE("user_id"),
	CONSTRAINT "professional_profiles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "professional_profiles_slug_format" CHECK ("professional_profiles"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length("professional_profiles"."slug") between 3 and 40),
	CONSTRAINT "professional_profiles_display_name_length" CHECK (char_length("professional_profiles"."display_name") between 1 and 80),
	CONSTRAINT "professional_profiles_bio_length" CHECK ("professional_profiles"."bio" is null or char_length("professional_profiles"."bio") <= 1000),
	CONSTRAINT "professional_profiles_business_name_length" CHECK ("professional_profiles"."business_name" is null or char_length("professional_profiles"."business_name") between 1 and 120),
	CONSTRAINT "professional_profiles_website_https" CHECK ("professional_profiles"."website_url" is null or "professional_profiles"."website_url" ~ '^https?://'),
	CONSTRAINT "professional_profiles_timezone_present" CHECK (char_length("professional_profiles"."timezone") > 0)
);
--> statement-breakpoint
CREATE TABLE "beauty_worlds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"booking_enabled" boolean DEFAULT false NOT NULL,
	"content_enabled" boolean DEFAULT false NOT NULL,
	"waitlist_enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "beauty_worlds_slug_unique" UNIQUE("slug"),
	CONSTRAINT "beauty_worlds_slug_format" CHECK ("beauty_worlds"."slug" ~ '^[a-z][a-z0-9-]{1,30}$')
);
--> statement-breakpoint
CREATE TABLE "professional_worlds" (
	"professional_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "professional_worlds_pkey" PRIMARY KEY("professional_id","world_id")
);
--> statement-breakpoint
CREATE TABLE "world_waitlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"world_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"participant_type" "waitlist_participant_type" NOT NULL,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_waitlist_identity_key" UNIQUE("user_id","world_id","participant_type")
);
--> statement-breakpoint
CREATE TABLE "professional_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"professional_id" uuid NOT NULL,
	"label" text NOT NULL,
	"address_line1" text,
	"address_line2" text,
	"city" text NOT NULL,
	"region" text,
	"postal_code" text,
	"country_code" char(2) NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"is_address_public" boolean DEFAULT false NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "professional_locations_id_professional_key" UNIQUE("id","professional_id"),
	CONSTRAINT "professional_locations_label_length" CHECK (char_length("professional_locations"."label") between 1 and 80),
	CONSTRAINT "professional_locations_country_code_format" CHECK ("professional_locations"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "professional_locations_coordinates_valid" CHECK (("professional_locations"."latitude" is null) = ("professional_locations"."longitude" is null) and ("professional_locations"."latitude" is null or ("professional_locations"."latitude" between -90 and 90 and "professional_locations"."longitude" between -180 and 180)))
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"professional_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_minor" integer NOT NULL,
	"currency" char(3) NOT NULL,
	"duration_minutes" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_id_professional_world_key" UNIQUE("id","professional_id","world_id"),
	CONSTRAINT "services_name_length" CHECK (char_length("services"."name") between 1 and 120),
	CONSTRAINT "services_description_length" CHECK ("services"."description" is null or char_length("services"."description") <= 1000),
	CONSTRAINT "services_price_valid" CHECK ("services"."price_minor" >= 0 and "services"."price_minor" <= 100000000),
	CONSTRAINT "services_currency_format" CHECK ("services"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "services_duration_valid" CHECK ("services"."duration_minutes" between 5 and 720)
);
--> statement-breakpoint
CREATE TABLE "look_media" (
	"look_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "look_media_pkey" PRIMARY KEY("look_id","media_id"),
	CONSTRAINT "look_media_position_key" UNIQUE("look_id","position"),
	CONSTRAINT "look_media_position_range" CHECK ("look_media"."position" between 0 and 9)
);
--> statement-breakpoint
CREATE TABLE "look_services" (
	"look_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"professional_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "look_services_pkey" PRIMARY KEY("look_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "looks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" text NOT NULL,
	"professional_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "look_status" DEFAULT 'draft' NOT NULL,
	"visibility" "look_visibility" DEFAULT 'public' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "looks_publicId_unique" UNIQUE("public_id"),
	CONSTRAINT "looks_id_professional_world_key" UNIQUE("id","professional_id","world_id"),
	CONSTRAINT "looks_public_id_format" CHECK ("looks"."public_id" ~ '^[A-Za-z0-9_-]{8,32}$'),
	CONSTRAINT "looks_title_length" CHECK (char_length("looks"."title") between 1 and 120),
	CONSTRAINT "looks_description_length" CHECK ("looks"."description" is null or char_length("looks"."description") <= 2000),
	CONSTRAINT "looks_published_has_timestamp" CHECK ("looks"."status" <> 'published' or "looks"."published_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "availability_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"professional_id" uuid NOT NULL,
	"location_id" uuid,
	"date" date NOT NULL,
	"type" "availability_exception_type" NOT NULL,
	"start_time" time,
	"end_time" time,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "availability_exceptions_times_paired" CHECK (("availability_exceptions"."start_time" is null) = ("availability_exceptions"."end_time" is null)),
	CONSTRAINT "availability_exceptions_interval_valid" CHECK ("availability_exceptions"."start_time" is null or "availability_exceptions"."end_time" > "availability_exceptions"."start_time"),
	CONSTRAINT "availability_exceptions_available_needs_times" CHECK ("availability_exceptions"."type" <> 'available' or "availability_exceptions"."start_time" is not null),
	CONSTRAINT "availability_exceptions_reason_length" CHECK ("availability_exceptions"."reason" is null or char_length("availability_exceptions"."reason") <= 200)
);
--> statement-breakpoint
CREATE TABLE "working_hours" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"professional_id" uuid NOT NULL,
	"location_id" uuid,
	"day_of_week" smallint NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "working_hours_day_valid" CHECK ("working_hours"."day_of_week" between 1 and 7),
	CONSTRAINT "working_hours_interval_valid" CHECK ("working_hours"."end_time" > "working_hours"."start_time")
);
--> statement-breakpoint
CREATE TABLE "booking_references" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"look_id" uuid,
	"look_title_snapshot" text,
	"position" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_references_booking_media_key" UNIQUE("booking_id","media_id"),
	CONSTRAINT "booking_references_booking_position_key" UNIQUE("booking_id","position"),
	CONSTRAINT "booking_references_position_range" CHECK ("booking_references"."position" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "booking_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" "booking_status",
	"to_status" "booking_status" NOT NULL,
	"changed_by_user_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_status_history_changed" CHECK ("booking_status_history"."from_status" is null or "booking_status_history"."from_status" <> "booking_status_history"."to_status"),
	CONSTRAINT "booking_status_history_reason_length" CHECK ("booking_status_history"."reason" is null or char_length("booking_status_history"."reason") <= 500)
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_user_id" uuid NOT NULL,
	"professional_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"world_id" uuid NOT NULL,
	"location_id" uuid,
	"look_id" uuid,
	"status" "booking_status" DEFAULT 'pending' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"service_name" text NOT NULL,
	"service_duration_minutes" integer NOT NULL,
	"price_minor" integer NOT NULL,
	"currency" char(3) NOT NULL,
	"client_note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_user_id" uuid,
	"cancellation_reason" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_time_order" CHECK ("bookings"."ends_at" > "bookings"."starts_at"),
	CONSTRAINT "bookings_duration_valid" CHECK ("bookings"."service_duration_minutes" between 5 and 720),
	CONSTRAINT "bookings_window_matches_duration" CHECK ("bookings"."ends_at" = "bookings"."starts_at" + make_interval(mins => "bookings"."service_duration_minutes")),
	CONSTRAINT "bookings_price_valid" CHECK ("bookings"."price_minor" >= 0),
	CONSTRAINT "bookings_currency_format" CHECK ("bookings"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "bookings_cancellation_consistency" CHECK ((("bookings"."status" = 'cancelled') = ("bookings"."cancelled_at" is not null)) and ("bookings"."cancelled_by_user_id" is null or "bookings"."cancelled_at" is not null)),
	CONSTRAINT "bookings_text_lengths" CHECK (("bookings"."client_note" is null or char_length("bookings"."client_note") <= 500) and ("bookings"."cancellation_reason" is null or char_length("bookings"."cancellation_reason") <= 500)),
	CONSTRAINT "bookings_idempotency_key_length" CHECK ("bookings"."idempotency_key" is null or char_length("bookings"."idempotency_key") between 8 and 128)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"actor_role" "user_role",
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text,
	"request_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_logs_action_format" CHECK ("audit_logs"."action" ~ '^[a-z_]+(\.[a-z_]+)+$'),
	CONSTRAINT "audit_logs_metadata_object" CHECK (jsonb_typeof("audit_logs"."metadata") = 'object')
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_avatar_media_id_media_assets_id_fk" FOREIGN KEY ("avatar_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "glow_ids" ADD CONSTRAINT "glow_ids_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_profiles" ADD CONSTRAINT "professional_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_profiles" ADD CONSTRAINT "professional_profiles_avatar_media_id_media_assets_id_fk" FOREIGN KEY ("avatar_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_worlds" ADD CONSTRAINT "professional_worlds_professional_id_professional_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professional_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_worlds" ADD CONSTRAINT "professional_worlds_world_id_beauty_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."beauty_worlds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_waitlist" ADD CONSTRAINT "world_waitlist_world_id_beauty_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."beauty_worlds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_waitlist" ADD CONSTRAINT "world_waitlist_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_locations" ADD CONSTRAINT "professional_locations_professional_id_professional_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professional_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_professional_world_fkey" FOREIGN KEY ("professional_id","world_id") REFERENCES "public"."professional_worlds"("professional_id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_media" ADD CONSTRAINT "look_media_look_id_looks_id_fk" FOREIGN KEY ("look_id") REFERENCES "public"."looks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_media" ADD CONSTRAINT "look_media_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_services" ADD CONSTRAINT "look_services_look_fkey" FOREIGN KEY ("look_id","professional_id","world_id") REFERENCES "public"."looks"("id","professional_id","world_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "look_services" ADD CONSTRAINT "look_services_service_fkey" FOREIGN KEY ("service_id","professional_id","world_id") REFERENCES "public"."services"("id","professional_id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "looks" ADD CONSTRAINT "looks_professional_world_fkey" FOREIGN KEY ("professional_id","world_id") REFERENCES "public"."professional_worlds"("professional_id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_professional_id_professional_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professional_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_location_fkey" FOREIGN KEY ("location_id","professional_id") REFERENCES "public"."professional_locations"("id","professional_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_professional_id_professional_profiles_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professional_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_location_fkey" FOREIGN KEY ("location_id","professional_id") REFERENCES "public"."professional_locations"("id","professional_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_references" ADD CONSTRAINT "booking_references_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_references" ADD CONSTRAINT "booking_references_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_references" ADD CONSTRAINT "booking_references_look_id_looks_id_fk" FOREIGN KEY ("look_id") REFERENCES "public"."looks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_look_id_looks_id_fk" FOREIGN KEY ("look_id") REFERENCES "public"."looks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancelled_by_user_id_users_id_fk" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_fkey" FOREIGN KEY ("service_id","professional_id","world_id") REFERENCES "public"."services"("id","professional_id","world_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_location_fkey" FOREIGN KEY ("location_id","professional_id") REFERENCES "public"."professional_locations"("id","professional_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "users_disabled_idx" ON "users" USING btree ("disabled_at") WHERE "users"."status" = 'disabled';--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "media_assets_owner_idx" ON "media_assets" USING btree ("owner_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "media_assets_pending_idx" ON "media_assets" USING btree ("created_at") WHERE "media_assets"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "professional_worlds_world_idx" ON "professional_worlds" USING btree ("world_id","professional_id");--> statement-breakpoint
CREATE INDEX "world_waitlist_world_idx" ON "world_waitlist" USING btree ("world_id","participant_type","created_at");--> statement-breakpoint
CREATE INDEX "professional_locations_professional_idx" ON "professional_locations" USING btree ("professional_id");--> statement-breakpoint
CREATE UNIQUE INDEX "professional_locations_one_primary_key" ON "professional_locations" USING btree ("professional_id") WHERE "professional_locations"."is_primary";--> statement-breakpoint
CREATE INDEX "professional_locations_geo_idx" ON "professional_locations" USING btree ("latitude","longitude") WHERE "professional_locations"."is_active" and "professional_locations"."latitude" is not null;--> statement-breakpoint
CREATE INDEX "professional_locations_city_idx" ON "professional_locations" USING btree ("country_code",lower("city")) WHERE "professional_locations"."is_active";--> statement-breakpoint
CREATE INDEX "services_professional_idx" ON "services" USING btree ("professional_id","is_active");--> statement-breakpoint
CREATE INDEX "services_world_idx" ON "services" USING btree ("world_id","professional_id") WHERE "services"."is_active";--> statement-breakpoint
CREATE INDEX "look_media_media_idx" ON "look_media" USING btree ("media_id");--> statement-breakpoint
CREATE INDEX "look_services_service_idx" ON "look_services" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "looks_feed_idx" ON "looks" USING btree ("published_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "looks"."status" = 'published' and "looks"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "looks_world_feed_idx" ON "looks" USING btree ("world_id","published_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "looks"."status" = 'published' and "looks"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "looks_portfolio_idx" ON "looks" USING btree ("professional_id","published_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "looks"."status" = 'published';--> statement-breakpoint
CREATE INDEX "availability_exceptions_lookup_idx" ON "availability_exceptions" USING btree ("professional_id","date");--> statement-breakpoint
CREATE INDEX "booking_status_history_booking_idx" ON "booking_status_history" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_idempotency_key" ON "bookings" USING btree ("client_user_id","idempotency_key") WHERE "bookings"."idempotency_key" is not null;--> statement-breakpoint
CREATE INDEX "bookings_professional_start_idx" ON "bookings" USING btree ("professional_id","starts_at");--> statement-breakpoint
CREATE INDEX "bookings_client_start_idx" ON "bookings" USING btree ("client_user_id","starts_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource_type","resource_id","created_at" DESC NULLS LAST);