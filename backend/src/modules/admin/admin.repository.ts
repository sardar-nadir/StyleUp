import "server-only";

import { and, count, desc, eq, sql } from "drizzle-orm";

import { getDb } from "@/infrastructure/db/client";
import { glowIds, users } from "@/infrastructure/db/schema";
import { substringPattern } from "@/shared/validation/search";

import type { AdminUsersQuery } from "./admin.schemas";

const columns = {
  id: users.id,
  name: users.name,
  email: users.email,
  emailVerified: users.emailVerified,
  role: users.role,
  status: users.status,
  createdAt: users.createdAt,
  disabledAt: users.disabledAt,
  glowId: glowIds.glowId,
};
const cursorTime = sql<string>`to_char(${users.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export async function findAdminUser(id: string) {
  const [user] = await getDb()
    .select(columns)
    .from(users)
    .leftJoin(glowIds, eq(glowIds.userId, users.id))
    .where(eq(users.id, id))
    .limit(1);
  return user;
}

export function listAdminUsers(
  query: AdminUsersQuery,
  after?: [string, string],
) {
  const pattern = query.q && substringPattern(query.q);
  const filters = and(
    pattern
      ? sql`(${users.name} ILIKE ${pattern} OR ${users.email} ILIKE ${pattern})`
      : undefined,
    query.role ? eq(users.role, query.role) : undefined,
    query.status ? eq(users.status, query.status) : undefined,
    query.from
      ? sql`${users.createdAt} >= ${query.from}::timestamptz`
      : undefined,
    query.to ? sql`${users.createdAt} < ${query.to}::timestamptz` : undefined,
  );
  const afterCursor = after
    ? sql`(${users.createdAt}, ${users.id}) < (${after[0]}::timestamptz, ${after[1]}::uuid)`
    : undefined;

  // Read counts and rows from the same snapshot during account changes.
  return getDb().transaction(
    async (tx) => {
      const rows = await tx
        .select({ user: columns, cursorTime })
        .from(users)
        .leftJoin(glowIds, eq(glowIds.userId, users.id))
        .where(and(filters, afterCursor))
        .orderBy(desc(users.createdAt), desc(users.id))
        .limit(query.limit + 1);
      const [counts] = await tx
        .select({
          totalCount: count(),
          filteredCount: filters
            ? sql`count(*) filter (where ${filters})`.mapWith(Number)
            : count(),
        })
        .from(users);
      return { rows, counts: counts! };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
