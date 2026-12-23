import { describe, expect, it } from "vitest";

import {
  computeBookingReadiness,
  computeOnboarding,
  type OnboardingFacts,
  type ReadinessFacts,
} from "@/modules/professionals/professionals.onboarding";
import { updateProfessionalProfileSchema } from "@/modules/professionals/professionals.schemas";
import { updateClientProfileSchema } from "@/modules/clients/clients.schemas";
import {
  onboardingSchema,
  updateMeSchema,
} from "@/modules/users/users.schemas";

const base: OnboardingFacts = {
  displayName: "Sam",
  bio: "Barber",
  emailVerified: true,
  worlds: 0,
  activeServices: 0,
  locations: 0,
  workingHours: 0,
  isPublished: false,
};
const step = (facts: OnboardingFacts, key: string) =>
  computeOnboarding(facts).steps.find((s) => s.key === key)!;

describe("professional onboarding (derived)", () => {
  it("can publish with only the basics and a verified email", () => {
    expect(computeOnboarding(base).canPublish).toBe(true);
  });

  it.each([
    ["no bio", { bio: null }],
    ["a blank bio", { bio: "   " }],
    ["no display name", { displayName: " " }],
    ["an unverified email", { emailVerified: false }],
  ])("cannot publish with %s", (_n, change) => {
    expect(computeOnboarding({ ...base, ...change }).canPublish).toBe(false);
  });

  it("reports later steps from real counts without blocking publishing", () => {
    const empty = computeOnboarding(base);
    for (const key of [
      "world_joined",
      "service_added",
      "location_added",
      "working_hours_set",
    ]) {
      expect(empty.steps.find((s) => s.key === key)).toMatchObject({
        done: false,
        requiredForPublish: false,
      });
    }
    const full = {
      ...base,
      worlds: 1,
      activeServices: 2,
      locations: 1,
      workingHours: 5,
    };
    expect(step(full, "world_joined").done).toBe(true);
    expect(step(full, "service_added").done).toBe(true);
    expect(step(full, "location_added").done).toBe(true);
    expect(step(full, "working_hours_set").done).toBe(true);
  });

  it("reports actual publication separately from eligibility", () => {
    expect(step(base, "published").done).toBe(false);
    expect(step({ ...base, isPublished: true }, "published").done).toBe(true);
  });
});

describe("booking readiness", () => {
  const ready: ReadinessFacts = {
    accountActive: true,
    emailVerified: true,
    isPublished: true,
    bookableWorlds: 1,
    bookableLocations: 1,
    bookableServices: 1,
    bookableHours: 1,
  };

  it("is ready when all requirements hold", () => {
    expect(computeBookingReadiness(ready).ready).toBe(true);
  });

  it.each([
    ["accountActive", false, "account_active"],
    ["emailVerified", false, "email_verified"],
    ["isPublished", false, "profile_published"],
    ["bookableWorlds", 0, "booking_world"],
    ["bookableLocations", 0, "active_location"],
    ["bookableServices", 0, "active_service"],
    ["bookableHours", 0, "working_hours"],
  ] as const)("blocks booking for %s", (field, value, key) => {
    const result = computeBookingReadiness({ ...ready, [field]: value });
    expect(result.ready).toBe(false);
    expect(
      result.requirements.filter((requirement) => !requirement.done),
    ).toEqual([{ key, done: false }]);
  });
});

describe("input schemas are strict", () => {
  it("rejects privileged and unknown keys everywhere", () => {
    for (const extra of [
      { role: "ADMIN" },
      { userId: "x" },
      { status: "disabled" },
      { id: "1" },
    ]) {
      expect(updateMeSchema.safeParse({ name: "A", ...extra }).success).toBe(
        false,
      );
      expect(
        updateClientProfileSchema.safeParse({ bio: "A", ...extra }).success,
      ).toBe(false);
      expect(
        updateProfessionalProfileSchema.safeParse({ bio: "A", ...extra })
          .success,
      ).toBe(false);
      expect(
        onboardingSchema.safeParse({ accountType: "CLIENT", ...extra }).success,
      ).toBe(false);
    }
  });

  it("accepts a client's photo and a unique set of worlds", () => {
    const parse = (input: unknown) =>
      updateClientProfileSchema.safeParse(input).success;
    expect(
      parse({ avatarMediaId: "4c3f1a3e-5b52-4f5d-9d6f-2a1c0f3e9b10" }),
    ).toBe(true);
    expect(parse({ avatarMediaId: null })).toBe(true);
    expect(parse({ avatarMediaId: "not-a-uuid" })).toBe(false);
    expect(parse({ worlds: ["hair", "nails"] })).toBe(true);
    expect(parse({ worlds: [] })).toBe(true);
    expect(parse({ worlds: ["hair", "hair"] })).toBe(false);
    expect(parse({ worlds: ["Hair"] })).toBe(false);
  });

  it("only allows the two public account types", () => {
    expect(onboardingSchema.safeParse({ accountType: "CLIENT" }).success).toBe(
      true,
    );
    expect(
      onboardingSchema.safeParse({ accountType: "PROFESSIONAL" }).success,
    ).toBe(true);
    expect(onboardingSchema.safeParse({ accountType: "ADMIN" }).success).toBe(
      false,
    );
    expect(onboardingSchema.safeParse({ accountType: "client" }).success).toBe(
      false,
    );
  });

  it("rejects empty updates", () => {
    expect(updateClientProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfessionalProfileSchema.safeParse({}).success).toBe(false);
  });
});
