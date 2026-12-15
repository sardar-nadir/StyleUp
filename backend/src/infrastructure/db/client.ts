import "server-only";

import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { getDatabaseEnv } from "@/config/env/server";
import { getLogger } from "@/infrastructure/logging/logger";

import * as schema from "./schema";
import type { Database } from "./types";

// Survives hot reloads in development so we do not leak a pool per edit.
const globalForDb = globalThis as typeof globalThis & {
  styleupDb?: Database;
};

function createDatabase(): Database {
  const env = getDatabaseEnv();

  // TLS is controlled by the connection string (use `sslmode=verify-full`).
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => {
    getLogger().error({ err: error }, "idle database connection failed");
  });
  // Lets Vercel close idle clients before suspending a function instance.
  attachDatabasePool(pool);

  return drizzle(pool, { schema, casing: "snake_case" });
}

/** Created on first use; importing this module opens no connection. */
export function getDb(): Database {
  return (globalForDb.styleupDb ??= createDatabase());
}
