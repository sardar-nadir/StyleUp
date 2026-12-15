import { loadEnvConfig } from "@next/env";
import { z } from "zod";

import { getLogger } from "../src/infrastructure/logging/logger";

import { mediaService } from "../src/modules/media/media.service";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(25)
    .parse(process.argv[2]);
  const result = await mediaService.cleanup(limit);
  const logger = getLogger();
  if (result.failed > 0)
    logger.error(
      { job: "media.cleanup", limit, ...result },
      "maintenance incomplete",
    );
  else
    logger.info(
      { job: "media.cleanup", limit, ...result },
      "maintenance completed",
    );
  if (result.failed > 0) process.exitCode = 1;
}

main().catch(() => {
  getLogger().error({ job: "media.cleanup" }, "maintenance failed");
  process.exitCode = 1;
});
