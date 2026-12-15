import { describe, expect, it } from "vitest";

import {
  exceptionWallTimes,
  resolveAvailabilityOverride,
} from "@/modules/availability/availability-time";
import {
  createExceptionSchema,
  workingIntervalSchema,
} from "@/modules/availability/availability.schemas";
import {
  createServiceSchema,
  updateServiceSchema,
} from "@/modules/services/services.schemas";

describe("service input", () => {
  const input = {
    name: "Cut",
    world: " Hair ",
    priceMinor: 0,
    currency: "pkr",
    durationMinutes: 5,
  };

  it("accepts boundary values and normalizes the currency and World", () => {
    expect(createServiceSchema.parse(input)).toMatchObject({
      world: "hair",
      currency: "PKR",
    });
    expect(
      createServiceSchema.safeParse({
        ...input,
        priceMinor: 100_000_000,
        durationMinutes: 720,
      }).success,
    ).toBe(true);
  });

  it.each([
    { currency: "ZZZ" },
    { currency: "US" },
    { priceMinor: 0.5 },
    { priceMinor: -1 },
    { priceMinor: 100_000_001 },
    { durationMinutes: 4 },
    { durationMinutes: 721 },
    { professionalId: crypto.randomUUID() },
  ])("rejects %j", (fields) => {
    expect(createServiceSchema.safeParse({ ...input, ...fields }).success).toBe(
      false,
    );
  });

  it("rejects updates to immutable World and ownership fields", () => {
    for (const patch of [
      { world: "hair" },
      { ownerId: "owner" },
      {},
      { id: crypto.randomUUID() },
    ]) {
      expect(updateServiceSchema.safeParse(patch).success).toBe(false);
    }
  });
});

describe("scheduling input", () => {
  it.each([1, 2, 3, 4, 5, 6, 7])(
    "accepts ISO weekday %s and midnight as an end boundary",
    (dayOfWeek) => {
      expect(
        workingIntervalSchema.parse({
          dayOfWeek,
          startTime: "20:30",
          endTime: "24:00",
        }),
      ).toMatchObject({
        dayOfWeek,
        locationId: null,
        startTime: "20:30:00",
        endTime: "24:00:00",
      });
    },
  );

  it.each([
    { dayOfWeek: 0 },
    { dayOfWeek: 8 },
    { startTime: "9:00" },
    { endTime: "09:00" },
    { endTime: "08:30" },
    { endTime: "24:01" },
    { startTime: "24:00" },
    { startTime: "09:61" },
  ])("rejects invalid intervals %j", (fields) => {
    expect(
      workingIntervalSchema.safeParse({
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "10:00",
        ...fields,
      }).success,
    ).toBe(false);
  });

  it("requires paired timezone-aware timestamps", () => {
    const input = {
      date: "2030-07-01",
      type: "available",
      startAt: "2030-07-01T08:00:00Z",
      endAt: "2030-07-01T10:00:00+01:00",
    };
    expect(createExceptionSchema.safeParse(input).success).toBe(true);
    expect(
      createExceptionSchema.safeParse({
        ...input,
        startAt: "2030-07-01T08:00:00",
      }).success,
    ).toBe(false);
    expect(
      createExceptionSchema.safeParse({ ...input, endAt: null }).success,
    ).toBe(false);
  });

  it("converts DST offsets, checks the local date and accepts the next midnight boundary", () => {
    expect(
      exceptionWallTimes(
        "2030-07-01",
        "2030-07-01T21:00:00Z",
        "2030-07-01T23:00:00Z",
        "Europe/London",
      ),
    ).toEqual({ startTime: "22:00:00", endTime: "24:00:00" });
    expect(() =>
      exceptionWallTimes(
        "2030-07-01",
        "2030-07-01T22:00:00Z",
        "2030-07-02T00:00:00Z",
        "Europe/London",
      ),
    ).toThrow("Validation failed");
  });

  it("gives closures precedence and applies half-open intervals only to matching dates and places", () => {
    const date = "2030-07-01";
    const rules = [
      {
        date,
        locationId: "studio",
        type: "available",
        startTime: "09:00:00",
        endTime: "11:00:00",
      },
      {
        date,
        locationId: null,
        type: "unavailable",
        startTime: "09:30:00",
        endTime: "10:00:00",
      },
    ] as const;
    expect(resolveAvailabilityOverride(rules, date, "studio", "09:30:00")).toBe(
      "unavailable",
    );
    expect(resolveAvailabilityOverride(rules, date, "studio", "10:00:00")).toBe(
      "available",
    );
    expect(
      resolveAvailabilityOverride(rules, date, "other", "10:00:00"),
    ).toBeNull();
    expect(
      resolveAvailabilityOverride(rules, "2030-07-02", "studio", "09:30:00"),
    ).toBeNull();
  });
});
