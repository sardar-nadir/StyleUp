import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Closed value sets. Adding a value later is a non-destructive
 * `ALTER TYPE ... ADD VALUE`. The role values must match `ROLES` in
 * modules/auth/roles.ts (checked by tests/unit/schema.test.ts).
 */
export const USER_ROLES = ["CLIENT", "PROFESSIONAL", "ADMIN"] as const;
export const userRole = pgEnum("user_role", USER_ROLES);

export const USER_STATUSES = ["active", "disabled"] as const;
export const userStatus = pgEnum("user_status", USER_STATUSES);

export const WAITLIST_PARTICIPANT_TYPES = ["client", "professional"] as const;
export const waitlistParticipantType = pgEnum(
  "waitlist_participant_type",
  WAITLIST_PARTICIPANT_TYPES,
);

export const MEDIA_KINDS = ["image", "video"] as const;
export const mediaKind = pgEnum("media_kind", MEDIA_KINDS);

export const MEDIA_STATUSES = [
  "pending",
  "verified",
  "rejected",
  "deleted",
] as const;
export const mediaStatus = pgEnum("media_status", MEDIA_STATUSES);

export const MEDIA_VISIBILITIES = ["public", "private"] as const;
export const mediaVisibility = pgEnum("media_visibility", MEDIA_VISIBILITIES);

export const LOOK_STATUSES = ["draft", "published", "archived"] as const;
export const lookStatus = pgEnum("look_status", LOOK_STATUSES);

/** `unlisted` Looks open via their share link but never appear in feeds. */
export const LOOK_VISIBILITIES = ["public", "unlisted"] as const;
export const lookVisibility = pgEnum("look_visibility", LOOK_VISIBILITIES);

/** `unavailable` removes time from working hours; `available` adds time. */
export const AVAILABILITY_EXCEPTION_TYPES = [
  "unavailable",
  "available",
] as const;
export const availabilityExceptionType = pgEnum(
  "availability_exception_type",
  AVAILABILITY_EXCEPTION_TYPES,
);

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
] as const;
export const bookingStatus = pgEnum("booking_status", BOOKING_STATUSES);

/** Statuses that occupy the professional's calendar (see bookings_no_overlap). */
export const BLOCKING_BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "completed",
] as const;
