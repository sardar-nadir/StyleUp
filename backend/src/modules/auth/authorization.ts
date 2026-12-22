import "server-only";

import {
  EmailNotVerifiedError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors";

import { verificationAllows } from "./email-verification-policy";
import { hasPermission, type Permission } from "./permissions";
import type { Role } from "./roles";

export interface AuthUser {
  id: string;
  role: Role;
  emailVerified: boolean;
}

export function assertRole(user: AuthUser, ...allowed: Role[]): void {
  if (!allowed.includes(user.role)) {
    throw new ForbiddenError();
  }
}

export function assertPermission(user: AuthUser, permission: Permission): void {
  if (!hasPermission(user.role, permission)) {
    throw new ForbiddenError();
  }
}

/** Sensitive and transactional features need a confirmed email address. */
export function assertVerified(user: AuthUser): void {
  if (!verificationAllows(user)) throw new EmailNotVerifiedError();
}

/**
 * Reports 404, not 403, so callers cannot probe which IDs exist. Admins get no
 * implicit bypass; add one explicitly where an admin feature needs it.
 */
export function assertOwnership(
  user: AuthUser,
  ownerId: string | null | undefined,
): void {
  if (!ownerId || ownerId !== user.id) {
    throw new NotFoundError();
  }
}
