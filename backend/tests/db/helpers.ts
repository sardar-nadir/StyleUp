import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { classifyDbError } from "@/infrastructure/db/errors";
import * as schema from "@/infrastructure/db/schema";
import type { Database } from "@/infrastructure/db/types";

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const dbEnabled = Boolean(TEST_DATABASE_URL);

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL is not set");
  return (pool ??= new Pool({ connectionString: TEST_DATABASE_URL, max: 12 }));
}

export function getTestDb(): Database {
  return drizzle(getPool(), { schema, casing: "snake_case" });
}

export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

/** Runs a statement and returns the classified failure, or null if it succeeded. */
export async function failure(
  sql: string,
  params: unknown[] = [],
): Promise<{ kind: string; constraint?: string } | null> {
  try {
    await getPool().query(sql, params);
    return null;
  } catch (error) {
    return classifyDbError(error);
  }
}

/** Removes every row from the domain tables (not the seeded worlds). */
export async function resetData(): Promise<void> {
  const client = await getPool().connect();
  try {
    // audit_logs forbids DELETE/TRUNCATE by design; the trigger is disabled only here, in the test database.
    await client.query("ALTER TABLE audit_logs DISABLE TRIGGER USER");
    await client.query(
      `TRUNCATE users, media_assets, media_usage_counters, beauty_worlds, rate_limits, verifications, audit_logs, contact_messages RESTART IDENTITY CASCADE`,
    );
    await client.query("ALTER TABLE audit_logs ENABLE TRIGGER USER");
  } finally {
    client.release();
  }
}

let counter = 0;
const next = () => (counter += 1);

export async function insertUser(
  role: "CLIENT" | "PROFESSIONAL" | "ADMIN" = "CLIENT",
): Promise<string> {
  const n = next();
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO users (name, email, role) VALUES ($1, $2, $3) RETURNING id`,
    [`User ${n}`, `user${n}@example.com`, role],
  );
  return rows[0]!.id;
}

export async function insertWorld(
  slug = `world-${next()}`,
  bookingEnabled = true,
): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO beauty_worlds (slug, name, booking_enabled) VALUES ($1, $2, $3) RETURNING id`,
    [slug, slug, bookingEnabled],
  );
  return rows[0]!.id;
}

export async function insertProfessional(worldIds: string[] = []): Promise<{
  userId: string;
  id: string;
}> {
  const userId = await insertUser("PROFESSIONAL");
  const n = next();
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO professional_profiles (user_id, slug, display_name, timezone)
     VALUES ($1, $2, $3, 'Europe/London') RETURNING id`,
    [userId, `pro-${n}`, `Pro ${n}`],
  );
  const id = rows[0]!.id;
  for (const worldId of worldIds) {
    await getPool().query(
      `INSERT INTO professional_worlds (professional_id, world_id) VALUES ($1, $2)`,
      [id, worldId],
    );
  }
  return { userId, id };
}

export async function insertLocation(professionalId: string): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO professional_locations (professional_id, label, city, country_code)
     VALUES ($1, 'Studio', 'London', 'GB') RETURNING id`,
    [professionalId],
  );
  return rows[0]!.id;
}

export async function insertService(
  professionalId: string,
  worldId: string,
  durationMinutes = 30,
): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO services (professional_id, world_id, name, price_minor, currency, duration_minutes)
     VALUES ($1, $2, 'Haircut', 2500, 'GBP', $3) RETURNING id`,
    [professionalId, worldId, durationMinutes],
  );
  return rows[0]!.id;
}

export async function insertMedia(ownerId: string): Promise<string> {
  const { rows } = await getPool().query<{ id: string }>(
    `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes)
     VALUES ($1, $2, 'image/jpeg', 1024) RETURNING id`,
    [ownerId, `uploads/${next()}.jpg`],
  );
  return rows[0]!.id;
}

export interface BookingFixture {
  clientId: string;
  professionalId: string;
  worldId: string;
  serviceId: string;
  locationId: string;
}

export async function bookingFixture(
  durationMinutes = 30,
): Promise<BookingFixture> {
  const worldId = await insertWorld();
  const pro = await insertProfessional([worldId]);
  return {
    clientId: await insertUser("CLIENT"),
    professionalId: pro.id,
    worldId,
    serviceId: await insertService(pro.id, worldId, durationMinutes),
    locationId: await insertLocation(pro.id),
  };
}

export function insertBookingSql(): string {
  return `INSERT INTO bookings
    (client_user_id, professional_id, service_id, world_id, location_id, status,
     starts_at, ends_at, service_name, service_duration_minutes, price_minor, currency)
    VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz,
            $7::timestamptz + make_interval(mins => $8::int),
            'Haircut', $8::int, 2500, 'GBP')`;
}

export function insertBooking(
  f: BookingFixture,
  startsAt: string,
  options: { status?: string; minutes?: number; locationId?: string } = {},
) {
  return getPool().query(insertBookingSql(), [
    f.clientId,
    f.professionalId,
    f.serviceId,
    f.worldId,
    options.locationId ?? f.locationId,
    options.status ?? "pending",
    startsAt,
    options.minutes ?? 30,
  ]);
}
