/**
 * Production seed: the six Beauty Worlds. Safe to run any number of times.
 *
 * Re-running refreshes only name, description and sort order. The capability
 * flags (booking / content / waitlist) are set on first insert and then belong
 * to operators, so re-seeding can never switch a launched world back off. To
 * launch a world, update its flags in the database (or a future admin tool).
 */
import { sql } from "drizzle-orm";

import { beautyWorlds } from "../schema";
import type { Database } from "../types";

export const BEAUTY_WORLD_SEEDS = [
  {
    slug: "hair",
    name: "Hair",
    description: "Cuts, styling, colour and barbering.",
    sortOrder: 1,
    bookingEnabled: true,
    contentEnabled: true,
    waitlistEnabled: false,
  },
  {
    slug: "nails",
    name: "Nails",
    description: "Manicures, pedicures and nail art.",
    sortOrder: 2,
    bookingEnabled: false,
    contentEnabled: false,
    waitlistEnabled: true,
  },
  {
    slug: "makeup",
    name: "Makeup",
    description: "Everyday, event and bridal makeup.",
    sortOrder: 3,
    bookingEnabled: false,
    contentEnabled: false,
    waitlistEnabled: true,
  },
  {
    slug: "skin",
    name: "Skin",
    description: "Facials and skincare treatments.",
    sortOrder: 4,
    bookingEnabled: false,
    contentEnabled: false,
    waitlistEnabled: true,
  },
  {
    slug: "eyes",
    name: "Eyes",
    description: "Brows, lashes and eye treatments.",
    sortOrder: 5,
    bookingEnabled: false,
    contentEnabled: false,
    waitlistEnabled: true,
  },
  {
    slug: "body",
    name: "Body",
    description: "Waxing, massage and body treatments.",
    sortOrder: 6,
    bookingEnabled: false,
    contentEnabled: false,
    waitlistEnabled: true,
  },
] as const;

export async function seedBeautyWorlds(db: Database): Promise<void> {
  await db
    .insert(beautyWorlds)
    .values(BEAUTY_WORLD_SEEDS.map((world) => ({ ...world })))
    .onConflictDoUpdate({
      target: beautyWorlds.slug,
      set: {
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        sortOrder: sql`excluded.sort_order`,
        updatedAt: sql`now()`,
      },
    });
}
