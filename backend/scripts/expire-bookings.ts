import { loadEnvConfig } from "@next/env";
import { z } from "zod";

import { getLogger } from "../src/infrastructure/logging/logger";

import { expirePendingBookings } from "../src/modules/bookings/bookings.service";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(200)
    .default(100)
    .parse(process.argv[2]);
  const expired = await expirePendingBookings(limit);
  getLogger().info(
    { job: "bookings.expire", expired, limit },
    "maintenance completed",
  );
}
main().catch(() => {
  getLogger().error({ job: "bookings.expire" }, "maintenance failed");
  process.exitCode = 1;
});
