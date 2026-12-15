import { describe, expect, it } from "vitest";

import { BEAUTY_WORLD_SEEDS } from "@/infrastructure/db/seeds/beauty-worlds";

describe("Beauty World seeds", () => {
  const bySlug = Object.fromEntries(BEAUTY_WORLD_SEEDS.map((w) => [w.slug, w]));

  it("defines the six worlds with unique slugs and order", () => {
    expect(BEAUTY_WORLD_SEEDS.map((w) => w.slug)).toEqual([
      "hair",
      "nails",
      "makeup",
      "skin",
      "eyes",
      "body",
    ]);
    expect(new Set(BEAUTY_WORLD_SEEDS.map((w) => w.sortOrder)).size).toBe(6);
  });

  it("uses slugs the database check constraint accepts", () => {
    for (const { slug } of BEAUTY_WORLD_SEEDS) {
      expect(slug).toMatch(/^[a-z][a-z0-9-]{1,30}$/);
    }
  });

  it("enables booking for Hair only", () => {
    expect(bySlug.hair).toMatchObject({
      bookingEnabled: true,
      contentEnabled: true,
    });
    for (const world of BEAUTY_WORLD_SEEDS.filter((w) => w.slug !== "hair")) {
      expect(world.bookingEnabled, world.slug).toBe(false);
    }
  });

  it("opens the waitlist for every world that is not bookable", () => {
    for (const world of BEAUTY_WORLD_SEEDS) {
      expect(world.waitlistEnabled, world.slug).toBe(!world.bookingEnabled);
    }
  });
});
