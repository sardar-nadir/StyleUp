/**
 * Double-booking protection and booking integrity, executed against a real
 * PostgreSQL. Skipped unless TEST_DATABASE_URL is set.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { classifyDbError } from "@/infrastructure/db/errors";

import {
  bookingFixture,
  closePool,
  dbEnabled,
  failure,
  getPool,
  insertBooking,
  insertBookingSql,
  insertLocation,
  insertUser,
  resetData,
  type BookingFixture,
} from "./helpers";

const T10 = "2030-06-03T10:00:00Z";
const T1030 = "2030-06-03T10:30:00Z";
const T1015 = "2030-06-03T10:15:00Z";

async function attempt(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    return classifyDbError(error);
  }
}

describe.skipIf(!dbEnabled)("bookings", () => {
  let f: BookingFixture;
  beforeEach(async () => {
    await resetData();
    f = await bookingFixture();
  });
  afterAll(closePool);

  describe("time and price checks", () => {
    it("rejects a window that does not match the snapshot duration", async () => {
      const error = await failure(
        `INSERT INTO bookings
          (client_user_id, professional_id, service_id, world_id, status, starts_at, ends_at,
           service_name, service_duration_minutes, price_minor, currency)
         VALUES ($1, $2, $3, $4, 'pending', $5, $6, 'Cut', 30, 2500, 'GBP')`,
        [
          f.clientId,
          f.professionalId,
          f.serviceId,
          f.worldId,
          T10,
          "2030-06-03T11:00:00Z",
        ],
      );
      expect(error).toMatchObject({
        kind: "check_violation",
        constraint: "bookings_window_matches_duration",
      });
    });

    it("rejects an end before the start", async () => {
      const error = await failure(
        `INSERT INTO bookings
          (client_user_id, professional_id, service_id, world_id, status, starts_at, ends_at,
           service_name, service_duration_minutes, price_minor, currency)
         VALUES ($1, $2, $3, $4, 'pending', $5, $6, 'Cut', 30, 2500, 'GBP')`,
        [f.clientId, f.professionalId, f.serviceId, f.worldId, T1030, T10],
      );
      expect(error?.kind).toBe("check_violation");
    });

    it("rejects a negative price and a bad currency", async () => {
      for (const [price, currency] of [
        [-5, "GBP"],
        [2500, "gbp"],
      ]) {
        const error = await failure(
          `INSERT INTO bookings
            (client_user_id, professional_id, service_id, world_id, status, starts_at, ends_at,
             service_name, service_duration_minutes, price_minor, currency)
           VALUES ($1, $2, $3, $4, 'pending', $5, $6, 'Cut', 30, $7, $8)`,
          [
            f.clientId,
            f.professionalId,
            f.serviceId,
            f.worldId,
            T10,
            T1030,
            price,
            currency,
          ],
        );
        expect(error?.kind).toBe("check_violation");
      }
    });

    it("requires a cancellation timestamp exactly for cancelled bookings", async () => {
      await insertBooking(f, T10);
      expect(
        (await failure(`UPDATE bookings SET status = 'cancelled'`))?.constraint,
      ).toBe("bookings_cancellation_consistency");
      expect(
        await failure(
          `UPDATE bookings SET status = 'cancelled', cancelled_at = now()`,
        ),
      ).toBeNull();
    });
  });

  describe("referential integrity", () => {
    it("rejects a service that belongs to another professional", async () => {
      const other = await bookingFixture();
      const error = await failure(insertBookingSql(), [
        f.clientId,
        f.professionalId,
        other.serviceId, // someone else's service
        f.worldId,
        f.locationId,
        "pending",
        T10,
        30,
      ]);
      expect(error?.kind).toBe("foreign_key_violation");
    });

    it("rejects a location that belongs to another professional", async () => {
      const other = await bookingFixture();
      const error = await failure(insertBookingSql(), [
        f.clientId,
        f.professionalId,
        f.serviceId,
        f.worldId,
        other.locationId,
        "pending",
        T10,
        30,
      ]);
      expect(error?.kind).toBe("foreign_key_violation");
    });

    it("keeps booking history: users and services cannot be deleted under it", async () => {
      await insertBooking(f, T10);
      expect(
        (await failure(`DELETE FROM users WHERE id = $1`, [f.clientId]))?.kind,
      ).toBe("restrict_violation");
      expect(
        (await failure(`DELETE FROM services WHERE id = $1`, [f.serviceId]))
          ?.kind,
      ).toBe("restrict_violation");
    });
  });

  describe("idempotency", () => {
    it("rejects a reused key for the same client, but not a different client or no key", async () => {
      const insert = (client: string, key: string | null, at: string) =>
        failure(
          `INSERT INTO bookings
            (client_user_id, professional_id, service_id, world_id, status, starts_at, ends_at,
             service_name, service_duration_minutes, price_minor, currency, idempotency_key)
           VALUES ($1, $2, $3, $4, 'pending', $5::timestamptz, $5::timestamptz + interval '30 minutes',
                   'Cut', 30, 2500, 'GBP', $6)`,
          [client, f.professionalId, f.serviceId, f.worldId, at, key],
        );
      const second = await insertUser();

      expect(await insert(f.clientId, "key-00000001", T10)).toBeNull();
      expect(
        await insert(f.clientId, "key-00000001", "2030-06-03T12:00:00Z"),
      ).toMatchObject({
        kind: "unique_violation",
        constraint: "bookings_idempotency_key",
      });
      expect(
        await insert(second, "key-00000001", "2030-06-03T13:00:00Z"),
      ).toBeNull();
      expect(await insert(f.clientId, null, "2030-06-03T14:00:00Z")).toBeNull();
      expect(await insert(f.clientId, null, "2030-06-03T15:00:00Z")).toBeNull();
    });
  });

  describe("double-booking prevention (bookings_no_overlap)", () => {
    it("rejects an identical slot", async () => {
      await insertBooking(f, T10);
      expect(await attempt(insertBooking(f, T10))).toMatchObject({
        kind: "exclusion_violation",
        constraint: "bookings_no_overlap",
      });
    });

    it("rejects a partial overlap from either side", async () => {
      await insertBooking(f, T10);
      expect((await attempt(insertBooking(f, T1015)))?.kind).toBe(
        "exclusion_violation",
      );
      expect(
        (await attempt(insertBooking(f, "2030-06-03T09:45:00Z")))?.kind,
      ).toBe("exclusion_violation");
    });

    it("rejects a booking that fully contains another", async () => {
      await insertBooking(f, T1015, { minutes: 15 });
      expect(
        (await attempt(insertBooking(f, T10, { minutes: 60 })))?.kind,
      ).toBe("exclusion_violation");
    });

    it("accepts adjacent bookings on both sides", async () => {
      await insertBooking(f, T10);
      expect(await attempt(insertBooking(f, T1030))).toBeNull();
      expect(
        await attempt(insertBooking(f, "2030-06-03T09:30:00Z")),
      ).toBeNull();
    });

    it.each(["pending", "confirmed", "completed"])(
      "a %s booking holds the calendar",
      async (status) => {
        await insertBooking(f, T10, { status });
        expect((await attempt(insertBooking(f, T10)))?.kind).toBe(
          "exclusion_violation",
        );
      },
    );

    it.each(["cancelled", "no_show"])(
      "a %s booking does not block the slot",
      async (status) => {
        await getPool().query(
          `INSERT INTO bookings
            (client_user_id, professional_id, service_id, world_id, status, starts_at, ends_at,
             service_name, service_duration_minutes, price_minor, currency, cancelled_at)
           VALUES ($1, $2, $3, $4, $5::booking_status, $6, $6::timestamptz + interval '30 minutes',
                   'Cut', 30, 2500, 'GBP', CASE WHEN $5::text = 'cancelled' THEN now() END)`,
          [f.clientId, f.professionalId, f.serviceId, f.worldId, status, T10],
        );
        expect(await attempt(insertBooking(f, T10))).toBeNull();
      },
    );

    it("frees the slot when a booking is cancelled, and blocks again if reinstated", async () => {
      await insertBooking(f, T10);
      await getPool().query(
        `UPDATE bookings SET status = 'cancelled', cancelled_at = now()`,
      );
      expect(await attempt(insertBooking(f, T10))).toBeNull();
      // Reinstating the cancelled one now collides with the replacement.
      expect(
        (
          await failure(
            `UPDATE bookings SET status = 'confirmed', cancelled_at = NULL WHERE status = 'cancelled'`,
          )
        )?.kind,
      ).toBe("exclusion_violation");
    });

    it("applies across locations of the same professional", async () => {
      await insertBooking(f, T10);
      const second = await insertLocation(f.professionalId);
      expect(
        (await attempt(insertBooking(f, T10, { locationId: second })))?.kind,
      ).toBe("exclusion_violation");
    });

    it("does not block a different professional at the same time", async () => {
      await insertBooking(f, T10);
      const other = await bookingFixture();
      expect(await attempt(insertBooking(other, T10))).toBeNull();
    });

    it("lets exactly one of many concurrent identical requests win", async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, () => attempt(insertBooking(f, T10))),
      );
      expect(results.filter((r) => r === null)).toHaveLength(1);
      for (const r of results.filter((r) => r !== null)) {
        expect(r?.kind).toBe("exclusion_violation");
      }
      const { rows } = await getPool().query(
        `SELECT count(*)::int AS n FROM bookings`,
      );
      expect(rows[0].n).toBe(1);
    });

    it("lets exactly one of several concurrent overlapping (not identical) requests win", async () => {
      // 30-minute bookings that all contain 10:25-10:30, so every pair overlaps.
      const starts = [
        T10,
        T1015,
        "2030-06-03T10:20:00Z",
        "2030-06-03T10:25:00Z",
      ];
      const results = await Promise.all(
        starts.map((s) => attempt(insertBooking(f, s))),
      );
      expect(results.filter((r) => r === null)).toHaveLength(1);
    });
  });

  describe("history and references", () => {
    it("rejects a status transition to the same status", async () => {
      await insertBooking(f, T10);
      const {
        rows: [booking],
      } = await getPool().query<{ id: string }>(`SELECT id FROM bookings`);
      const error = await failure(
        `INSERT INTO booking_status_history (booking_id, from_status, to_status) VALUES ($1, 'pending', 'pending')`,
        [booking!.id],
      );
      expect(error?.kind).toBe("check_violation");
    });
  });
});
