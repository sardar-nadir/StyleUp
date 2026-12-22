import { emailVerificationRequired } from "@/modules/auth/email-verification-policy";

import type {
  BookingReadinessDto,
  OnboardingStep,
  ProfessionalOnboardingDto,
} from "./professionals.dto";

export interface OnboardingFacts {
  displayName: string;
  bio: string | null;
  emailVerified: boolean;
  worlds: number;
  activeServices: number;
  locations: number;
  workingHours: number;
  isPublished: boolean;
}

export interface ReadinessFacts {
  accountActive: boolean;
  emailVerified: boolean;
  isPublished: boolean;
  bookableWorlds: number;
  bookableLocations: number;
  bookableServices: number;
  bookableHours: number;
}

/** Every requirement must hold; none is stored, all come from real rows. */
export function computeBookingReadiness(
  facts: ReadinessFacts,
): BookingReadinessDto {
  const requirements: BookingReadinessDto["requirements"] = [
    { key: "account_active", done: facts.accountActive },
    ...(emailVerificationRequired()
      ? [{ key: "email_verified" as const, done: facts.emailVerified }]
      : []),
    { key: "profile_published", done: facts.isPublished },
    { key: "booking_world", done: facts.bookableWorlds > 0 },
    { key: "active_location", done: facts.bookableLocations > 0 },
    { key: "active_service", done: facts.bookableServices > 0 },
    { key: "working_hours", done: facts.bookableHours > 0 },
  ];
  return { ready: requirements.every((r) => r.done), requirements };
}

/**
 * The checklist is derived from current rows. Publishing requires the basic
 * profile and a verified email. Booking has its own requirements.
 */
export function computeOnboarding(
  facts: OnboardingFacts,
): ProfessionalOnboardingDto {
  const steps: OnboardingStep[] = [
    {
      key: "profile_basics",
      done:
        facts.displayName.trim().length > 0 &&
        (facts.bio?.trim().length ?? 0) > 0,
      requiredForPublish: true,
    },
    ...(emailVerificationRequired()
      ? [
          {
            key: "email_verified" as const,
            done: facts.emailVerified,
            requiredForPublish: true,
          },
        ]
      : []),
    { key: "world_joined", done: facts.worlds > 0, requiredForPublish: false },
    {
      key: "service_added",
      done: facts.activeServices > 0,
      requiredForPublish: false,
    },
    {
      key: "location_added",
      done: facts.locations > 0,
      requiredForPublish: false,
    },
    {
      key: "working_hours_set",
      done: facts.workingHours > 0,
      requiredForPublish: false,
    },
    {
      key: "published",
      done: facts.isPublished,
      requiredForPublish: false,
    },
  ];
  return {
    canPublish: steps.every((s) => !s.requiredForPublish || s.done),
    steps,
  };
}
