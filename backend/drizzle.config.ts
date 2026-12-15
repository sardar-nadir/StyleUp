import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

import { migrationEnvSchema, parseEnv } from "./src/config/env/schemas";

// Load .env files in the same order as Next.js.
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const env = parseEnv(migrationEnvSchema, process.env);
// Prefer a direct (non-pooled) connection for migrations.
const url =
  env.DATABASE_MIGRATION_URL ?? env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/infrastructure/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  strict: true,
  verbose: true,
  // `generate` works offline; `migrate` and `studio` need a URL.
  ...(url ? { dbCredentials: { url } } : {}),
});
