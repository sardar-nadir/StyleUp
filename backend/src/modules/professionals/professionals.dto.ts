import type {
  PublicLocationDto,
  PublicProfessionalWorldDto,
} from "./locations.dto";
import type { PublicServiceDto } from "@/modules/services/services.dto";
import type { PublicLookDto } from "@/modules/looks/looks.service";

export interface OnboardingStep {
  key:
    | "profile_basics"
    | "email_verified"
    | "world_joined"
    | "service_added"
    | "location_added"
    | "working_hours_set"
    | "published";
  done: boolean;
  /** Whether this step must be done before the profile can be published. */
  requiredForPublish: boolean;
}

export interface ProfessionalOnboardingDto {
  /** True when every `requiredForPublish` step is done. */
  canPublish: boolean;
  steps: OnboardingStep[];
}

export interface BookingReadinessRequirement {
  key:
    | "account_active"
    | "email_verified"
    | "profile_published"
    | "booking_world"
    | "active_location"
    | "active_service"
    | "working_hours";
  done: boolean;
}

/**
 * Configuration readiness. It does not indicate appointment availability.
 */
export interface BookingReadinessDto {
  ready: boolean;
  requirements: BookingReadinessRequirement[];
}

export interface MyProfessionalOnboardingDto extends ProfessionalOnboardingDto {
  booking: BookingReadinessDto;
}

export interface ProfessionalProfileDto {
  glowId: string;
  slug: string;
  displayName: string;
  bio: string | null;
  businessName: string | null;
  websiteUrl: string | null;
  timezone: string;
  isPublic: boolean;
  shareUrl: string;
  /** Vanity link by slug. */
  slugUrl: string;
  /** Null when unset or when the image is no longer a public portfolio image. */
  avatar: { mediaId: string; accessUrl: string } | null;
  onboarding: ProfessionalOnboardingDto;
}

/** Public allowlist. Nothing else is ever added to a public Professional response. */
export interface PublicProfessionalProfileDto {
  type: "PROFESSIONAL";
  glowId: string;
  slug: string;
  displayName: string;
  bio: string | null;
  businessName: string | null;
  websiteUrl: string | null;
  timezone: string;
  /** Canonical GlowID link. */
  shareUrl: string;
  /** Vanity link by slug. */
  slugUrl: string;
  avatar: { accessUrl: string } | null;
  /** Joined worlds that are open (booking or content enabled). */
  worlds: PublicProfessionalWorldDto[];
  /** Active locations; street level only when the owner made it public. */
  locations: PublicLocationDto[];
  services: (PublicServiceDto & {
    booking: {
      eligible: boolean;
      entryUrl: string | null;
      nextAvailableAt: string | null;
    };
  })[];
  portfolio: { url: string; items: PublicLookDto[]; nextCursor: string | null };
  booking: { ready: boolean; nextAvailableAt: string | null };
}
