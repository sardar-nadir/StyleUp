import "server-only";

import { and, eq, ne } from "drizzle-orm";

import { accounts, users } from "@/infrastructure/db/schema";
import type { DbExecutor } from "@/infrastructure/db/types";

export async function findAccount(db: DbExecutor, userId: string) {
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      emailVerified: users.emailVerified,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

/** Email/password accounts choose their type at registration; social ones do not. */
export async function hasCredentialAccount(
  db: DbExecutor,
  userId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")),
    )
    .limit(1);
  return Boolean(row);
}

export async function updateName(db: DbExecutor, userId: string, name: string) {
  await db.update(users).set({ name }).where(eq(users.id, userId));
}

/** Row-locks the user so concurrent onboarding calls serialise. */
export async function lockUser(db: DbExecutor, userId: string) {
  const [row] = await db
    .select({ role: users.role, status: users.status, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .for("update")
    .limit(1);
  return row ?? null;
}

/** Never touches an ADMIN row, whatever the caller passes. */
export async function setPublicRole(
  db: DbExecutor,
  userId: string,
  role: "CLIENT" | "PROFESSIONAL",
) {
  await db
    .update(users)
    .set({ role })
    .where(and(eq(users.id, userId), ne(users.role, "ADMIN")));
}
