import { describe, expect, it } from "vitest";

import { discoveryQuerySchema } from "@/modules/discovery/discovery.schemas";
import { boundingBox } from "@/modules/discovery/geo";
import { substringPattern } from "@/shared/validation/search";

describe("discovery input and geographic bounds", () => {
  it("validates coordinates, radius, price comparisons and strict input", () => {
    for (const invalid of [
      { latitude: "0" },
      { latitude: "91", longitude: "0" },
      { latitude: "0", longitude: "-181" },
      { latitude: "0", longitude: "0", radiusKm: "0" },
      { latitude: "0", longitude: "0", radiusKm: "101" },
      { latitude: " ", longitude: "0" },
      { radiusKm: "1" },
      { sort: "distance" },
      { sort: "price" },
      { minPriceMinor: "500", maxPriceMinor: "100", currency: "GBP" },
      { priceMin: "1" },
      { q: "ab" },
    ])
      expect(discoveryQuerySchema.safeParse(invalid).success).toBe(false);
    expect(
      discoveryQuerySchema.parse({
        latitude: "0",
        longitude: "180",
        bookingReady: "false",
      }),
    ).toMatchObject({
      nearby: { latitude: 0, longitude: 180, radiusKm: 25 },
      sort: "distance",
      bookingReady: false,
    });
  });

  it("wraps longitude at either side of the antimeridian and omits the longitude bound at the poles", () => {
    const east = boundingBox({ latitude: 0, longitude: 179.9, radiusKm: 30 });
    const west = boundingBox({ latitude: 0, longitude: -179.9, radiusKm: 30 });
    expect(east.longitude).toMatchObject({ wraps: true });
    expect(east.longitude!.east).toBeLessThan(-179);
    expect(west.longitude!.west).toBeGreaterThan(179);
    expect(
      boundingBox({ latitude: 89.9, longitude: 90, radiusKm: 30 }),
    ).toMatchObject({ north: 90, longitude: null });
  });

  it("uses literal substring matching for wildcard and escape characters", () => {
    expect(substringPattern(String.raw`a%_\b`)).toBe(String.raw`%a\%\_\\b%`);
  });
});
