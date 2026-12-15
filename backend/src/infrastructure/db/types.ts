import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import type * as schema from "./schema";

/** Shared by the app client (client.ts), seeds and tests. Safe to import anywhere on the server. */
export type Database = NodePgDatabase<typeof schema>;

/**
 * What repositories accept: the database or an open transaction, so one function
 * serves both. (`db.transaction(async (tx) => ...)` passes `tx`.)
 */
export type DbExecutor = Pick<
  Database,
  "select" | "insert" | "update" | "delete" | "execute"
>;
