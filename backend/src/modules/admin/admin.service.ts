import "server-only";

import { z } from "zod";

import { recordAuditBestEffort } from "@/modules/audit/audit.service";
import {
  disableAccount,
  reactivateAccount,
} from "@/modules/auth/account-lifecycle.service";
import { assertPermission, type AuthUser } from "@/modules/auth/authorization";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import { NotFoundError } from "@/shared/errors";

import { findAdminUser, listAdminUsers } from "./admin.repository";
import type { AdminUsersQuery } from "./admin.schemas";

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
type AdminUser = NonNullable<Awaited<ReturnType<typeof findAdminUser>>>;

function toDto(user: AdminUser) {
  return {
    ...user,
    createdAt: user.createdAt.toISOString(),
    disabledAt: user.disabledAt?.toISOString() ?? null,
  };
}

export async function getAdminUsers(
  actor: AuthUser,
  query: AdminUsersQuery,
  requestId: string,
) {
  assertPermission(actor, "admin.users.read");
  const after = query.cursor
    ? decodeCursor(query.cursor, cursorSchema)
    : undefined;
  const { rows, counts } = await listAdminUsers(query, after);
  const page = buildPage(rows, query.limit, ({ user, cursorTime }) =>
    encodeCursor([cursorTime, user.id]),
  );
  await recordAuditBestEffort({
    action: "admin.users_listed",
    actorUserId: actor.id,
    actorRole: actor.role,
    resourceType: "user",
    requestId,
    metadata: { returned: page.items.length },
  });
  return {
    items: page.items.map(({ user }) => toDto(user)),
    nextCursor: page.nextCursor,
    counts,
  };
}

export async function getAdminUser(
  actor: AuthUser,
  userId: string,
  requestId: string,
) {
  assertPermission(actor, "admin.users.read");
  const user = await findAdminUser(userId);
  if (!user) throw new NotFoundError();
  await recordAuditBestEffort({
    action: "admin.user_viewed",
    actorUserId: actor.id,
    actorRole: actor.role,
    resourceType: "user",
    resourceId: userId,
    requestId,
  });
  return toDto(user);
}

export { disableAccount, reactivateAccount };
