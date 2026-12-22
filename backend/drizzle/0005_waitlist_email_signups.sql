CREATE TABLE "world_waitlist_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"world_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_waitlist_emails_world_email_key" UNIQUE("world_id","email"),
	CONSTRAINT "world_waitlist_emails_canonical" CHECK ("world_waitlist_emails"."email" = lower(btrim("world_waitlist_emails"."email")) and char_length("world_waitlist_emails"."email") between 1 and 254)
);
--> statement-breakpoint
ALTER TABLE "world_waitlist_emails" ADD CONSTRAINT "world_waitlist_emails_world_id_beauty_worlds_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."beauty_worlds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_waitlist_emails_cursor_idx" ON "world_waitlist_emails" USING btree ("created_at","id");