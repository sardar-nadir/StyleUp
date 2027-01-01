import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { is, Relations } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import * as schema from "@/infrastructure/db/schema";
import { BOOKING_STATUSES, USER_ROLES } from "@/infrastructure/db/schema/enums";
import { ROLES } from "@/modules/auth/roles";

const tables = Object.values(schema)
  .flatMap((value: unknown) => (is(value, PgTable) ? [value as PgTable] : []))
  .map((table) => ({ table, config: getTableConfig(table) }));

const byName = (name: string) => {
  const found = tables.find(({ config }) => config.name === name);
  if (!found) throw new Error(`Missing table ${name}`);
  return found.config;
};

const EXPECTED_TABLES = [
  "accounts",
  "audit_logs",
  "availability_exceptions",
  "beauty_worlds",
  "booking_references",
  "booking_status_history",
  "bookings",
  "client_profiles",
  "client_worlds",
  "contact_messages",
  "glow_ids",
  "look_media",
  "look_services",
  "looks",
  "media_assets",
  "media_usage_counters",
  "notification_recipients",
  "notifications",
  "professional_locations",
  "professional_profiles",
  "professional_worlds",
  "rate_limits",
  "services",
  "sessions",
  "users",
  "verifications",
  "working_hours",
  "world_waitlist",
  "world_waitlist_emails",
].sort();

describe("schema inventory", () => {
  it("exports exactly the documented tables", () => {
    expect(tables.map(({ config }) => config.name).sort()).toEqual(
      EXPECTED_TABLES,
    );
  });

  it("gives every table a primary key", () => {
    for (const { config } of tables) {
      const hasPk =
        config.columns.some((column) => column.primary) ||
        config.primaryKeys.length > 0;
      expect(hasPk, `${config.name} has no primary key`).toBe(true);
    }
  });

  it("uses timezone-aware timestamps everywhere", () => {
    for (const { config } of tables) {
      for (const column of config.columns) {
        if (column.columnType === "PgTimestamp") {
          expect(
            (column as unknown as { withTimezone: boolean }).withTimezone,
            `${config.name}.${column.name}`,
          ).toBe(true);
        }
      }
    }
  });

  it("stores money as integers, never floats", () => {
    for (const name of ["services", "bookings"]) {
      const column = byName(name).columns.find((c) => c.name === "priceMinor");
      expect(column?.columnType, name).toBe("PgInteger");
    }
  });

  it("declares relations for the main entities", () => {
    const relationExports = Object.values(schema).filter((value) =>
      is(value, Relations),
    );
    expect(relationExports.length).toBeGreaterThanOrEqual(19);
  });
});

describe("enums", () => {
  it("keeps roles in sync with the authorization module", () => {
    expect([...USER_ROLES]).toEqual([...ROLES]);
  });

  it("has the documented booking lifecycle", () => {
    expect([...BOOKING_STATUSES]).toEqual([
      "pending",
      "confirmed",
      "completed",
      "cancelled",
      "no_show",
    ]);
  });
});

describe("relationship integrity", () => {
  const fkNames = (table: string) =>
    byName(table).foreignKeys.map((fk) => ({
      name: fk.getName(),
      columns: fk.reference().columns.map((c) => c.name),
      foreign: getTableConfig(fk.reference().foreignTable).name,
      onDelete: fk.onDelete,
    }));

  it("restricts services to worlds the professional belongs to", () => {
    expect(fkNames("services")).toContainEqual(
      expect.objectContaining({
        foreign: "professional_worlds",
        columns: ["professionalId", "worldId"],
      }),
    );
  });

  it("ties bookings to a service of the same professional and world", () => {
    expect(fkNames("bookings")).toContainEqual(
      expect.objectContaining({
        foreign: "services",
        columns: ["serviceId", "professionalId", "worldId"],
      }),
    );
    expect(fkNames("bookings")).toContainEqual(
      expect.objectContaining({
        foreign: "professional_locations",
        columns: ["locationId", "professionalId"],
      }),
    );
  });

  it("links Looks to services of the same professional and world", () => {
    const names = fkNames("look_services");
    expect(names).toContainEqual(
      expect.objectContaining({
        foreign: "looks",
        columns: ["lookId", "professionalId", "worldId"],
      }),
    );
    expect(names).toContainEqual(
      expect.objectContaining({
        foreign: "services",
        columns: ["serviceId", "professionalId", "worldId"],
      }),
    );
  });

  it("never cascade-deletes historical records", () => {
    for (const table of [
      "bookings",
      "booking_references",
      "booking_status_history",
      "audit_logs",
      "glow_ids",
      "media_assets",
    ]) {
      for (const fk of fkNames(table)) {
        expect(fk.onDelete, `${table}.${fk.name}`).not.toBe("cascade");
      }
    }
  });
});

describe("declared invariants", () => {
  const checks = (table: string) => byName(table).checks.map((c) => c.name);

  it.each([
    [
      "services",
      [
        "services_price_valid",
        "services_duration_valid",
        "services_currency_format",
      ],
    ],
    [
      "bookings",
      [
        "bookings_time_order",
        "bookings_window_matches_duration",
        "bookings_cancellation_consistency",
      ],
    ],
    ["users", ["users_disabled_consistency"]],
    ["glow_ids", ["glow_ids_format"]],
    [
      "media_assets",
      ["media_assets_mvp_images_only", "media_assets_lifecycle_consistency"],
    ],
    [
      "working_hours",
      ["working_hours_interval_valid", "working_hours_day_valid"],
    ],
    ["professional_locations", ["professional_locations_coordinates_valid"]],
  ])("%s declares its check constraints", (table, expected) => {
    expect(checks(table)).toEqual(expect.arrayContaining(expected));
  });

  it("prevents duplicate waitlist registrations", () => {
    expect(
      byName("world_waitlist").uniqueConstraints.map((u) => u.name),
    ).toContain("world_waitlist_identity_key");
  });

  it("indexes the feed, calendar and discovery access paths", () => {
    const indexes = (table: string) =>
      byName(table).indexes.map((index) => index.config.name);
    expect(indexes("looks")).toEqual(
      expect.arrayContaining([
        "looks_feed_idx",
        "looks_world_feed_idx",
        "looks_portfolio_idx",
      ]),
    );
    expect(indexes("bookings")).toEqual(
      expect.arrayContaining([
        "bookings_professional_start_idx",
        "bookings_client_start_idx",
      ]),
    );
    expect(indexes("professional_locations")).toEqual(
      expect.arrayContaining(["professional_locations_geo_idx"]),
    );
  });
});
