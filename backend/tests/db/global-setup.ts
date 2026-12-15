/**
 * Prepares the isolated test database once per run: refuses unsafe targets,
 * wipes the `public` and `drizzle` schemas, then applies every migration.
 *
 * Runs only when TEST_DATABASE_URL is set; otherwise the db tests skip.
 */
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

function identity(url: string): string {
  const { hostname, port, pathname } = new URL(url);
  return `${hostname}:${port || "5432"}${pathname}`;
}

export default async function setup(): Promise<void> {
  loadEnvConfig(process.cwd(), true);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;

  if (process.env.TEST_DATABASE_ALLOW_RESET !== "true") {
    throw new Error(
      "Refusing to reset TEST_DATABASE_URL: set TEST_DATABASE_ALLOW_RESET=true. " +
        "The test run DROPS the public and drizzle schemas of that database.",
    );
  }

  const target = identity(url);
  for (const name of [
    "DATABASE_URL",
    "DATABASE_URL_UNPOOLED",
    "DATABASE_MIGRATION_URL",
  ]) {
    const other = process.env[name];
    if (other && identity(other) === target) {
      throw new Error(
        `TEST_DATABASE_URL points at the same database as ${name}. Use a separate, disposable database.`,
      );
    }
  }
  if (!/test/i.test(new URL(url).pathname)) {
    throw new Error(
      'The test database name must contain "test" (for example styleup_test).',
    );
  }

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
    await pool.query("DROP SCHEMA IF EXISTS public CASCADE");
    await pool.query("CREATE SCHEMA public");
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  } finally {
    await pool.end();
  }
}
