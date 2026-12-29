import { describe, expect, it } from "vitest";

import { pendingExpiresAt } from "@/modules/bookings/booking-expiry";

const now = new Date("2027-01-05T12:00:00.000Z");
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(now.getTime() + hours * HOUR);

describe("pendingExpiresAt", () => {
  it("closes a request an hour before a visit that is near", () => {
    expect(pendingExpiresAt(now, inHours(3), 24)).toEqual(inHours(2));
    expect(pendingExpiresAt(now, inHours(24), 24)).toEqual(inHours(23));
  });

  it("keeps the configured hours for a visit further away", () => {
    expect(pendingExpiresAt(now, inHours(25), 24)).toEqual(inHours(24));
    expect(pendingExpiresAt(now, inHours(200), 24)).toEqual(inHours(24));
  });
});
