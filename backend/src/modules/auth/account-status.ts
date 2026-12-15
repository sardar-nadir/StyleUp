import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import { users } from "@/infrastructure/db/schema";

/** Disabled or missing accounts are treated as not active. */
export async function isAccountActive(userId: string): Promise<boolean> {
  const [user] = await getDb()
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user?.status === "active";
}
