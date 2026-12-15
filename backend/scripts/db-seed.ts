/**
 * Seed runner.
 *   npm run db:seed       Beauty Worlds (safe for production, idempotent)
 *   npm run db:seed:dev   Beauty Worlds + sample fixtures (development only)
 *
 * Uses the direct (non-pooled) URL when available, like migrations.
 */
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { migrationEnvSchema, parseEnv } from "../src/config/env/schemas";
import { seedBeautyWorlds } from "../src/infrastructure/db/seeds/beauty-worlds";
import { seedDevFixtures } from "../src/infrastructure/db/seeds/dev-fixtures";
import * as schema from "../src/infrastructure/db/schema";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const withFixtures = process.argv.includes("--dev");

  if (withFixtures) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Refusing to load dev fixtures with NODE_ENV=production.",
      );
    }
    if (process.env.ALLOW_DEV_FIXTURES !== "true") {
      throw new Error(
        "Dev fixtures create sample users and data. Set ALLOW_DEV_FIXTURES=true " +
          "only when the target database is a disposable development database.",
      );
    }
  }

  const env = parseEnv(migrationEnvSchema, process.env);
  const url =
    env.DATABASE_MIGRATION_URL ?? env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
  if (!url) throw new Error("No database URL configured.");

  // Print the host only, never the credentials.
  console.log(`Seeding database at ${new URL(url).hostname}`);

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const db = drizzle(pool, { schema, casing: "snake_case" });
    await seedBeautyWorlds(db);
    console.log("Beauty Worlds seeded.");
    if (withFixtures) {
      await seedDevFixtures(db);
      console.log("Development fixtures seeded.");
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Seeding failed");
  process.exitCode = 1;
});
