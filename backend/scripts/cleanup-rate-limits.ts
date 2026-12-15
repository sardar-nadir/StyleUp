import { loadEnvConfig } from "@next/env";
import { z } from "zod";

import { getLogger } from "../src/infrastructure/logging/logger";
import { pruneStaleRateLimits } from "../src/server/http/db-rate-limit";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(5000)
    .default(1000)
    .parse(process.argv[2]);
  const deleted = await pruneStaleRateLimits(limit);
  getLogger().info(
    { job: "rate-limits.cleanup", deleted, limit },
    "maintenance completed",
  );
}

main().catch(() => {
  getLogger().error({ job: "rate-limits.cleanup" }, "maintenance failed");
  process.exitCode = 1;
});
