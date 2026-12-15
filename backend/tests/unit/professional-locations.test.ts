import { describe, expect, it } from "vitest";

import {
  createLocationSchema,
  updateLocationSchema,
} from "@/modules/professionals/locations.schemas";
import { updateProfessionalProfileSchema } from "@/modules/professionals/professionals.schemas";

const location = { label: "Studio", city: "Leeds", countryCode: "gb" };

describe("location and time zone validation", () => {
  it("normalizes addresses and accepts paired coordinates on the boundary", () => {
    expect(
      createLocationSchema.parse({
        ...location,
        addressLine1: " 12 Main Street ",
        addressLine2: " ",
        latitude: 90,
        longitude: -180,
      }),
    ).toMatchObject({
      countryCode: "GB",
      addressLine1: "12 Main Street",
      addressLine2: null,
      latitude: 90,
      longitude: -180,
    });
    expect(
      updateLocationSchema.safeParse({ latitude: null, longitude: null })
        .success,
    ).toBe(true);
  });

  it.each([
    { city: " " },
    { countryCode: "not-a-country" },
    { countryCode: "ZZ" },
    { countryCode: "XX" },
    { addressLine1: "first\nsecond" },
    { postalCode: "X".repeat(21) },
    { latitude: 10 },
    { latitude: null, longitude: 1 },
    { latitude: 91, longitude: 20 },
    { latitude: 0, longitude: -181 },
    { professionalId: crypto.randomUUID() },
    { isActive: false },
  ])("rejects invalid create fields %j", (fields) => {
    expect(
      createLocationSchema.safeParse({ ...location, ...fields }).success,
    ).toBe(false);
  });

  it.each([{}, { latitude: null }, { isPrimary: false }, { ownerId: "x" }])(
    "rejects invalid patches %j",
    (patch) => {
      expect(updateLocationSchema.safeParse(patch).success).toBe(false);
    },
  );

  it("accepts named time zones and rejects unknown names and fixed offsets", () => {
    expect(
      updateProfessionalProfileSchema.parse({ timezone: " Europe/London " })
        .timezone,
    ).toBe("Europe/London");
    for (const timezone of ["Mars/Olympus", "+05:00"]) {
      expect(
        updateProfessionalProfileSchema.safeParse({ timezone }).success,
      ).toBe(false);
    }
  });
});
