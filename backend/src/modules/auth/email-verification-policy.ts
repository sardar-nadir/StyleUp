import "server-only";

import { sql, type SQLWrapper } from "drizzle-orm";

import { getEmailVerificationEnv } from "@/config/env/server";

import { emailDeliveryAvailable } from "@/infrastructure/email";

import { isPublicRole } from "./roles";

export function emailVerificationRequired() {
  return getEmailVerificationEnv().EMAIL_VERIFICATION_REQUIRED;
}

export function emailVerificationRequiredFor(role: string) {
  return !isPublicRole(role) || emailVerificationRequired();
}

/** The caller must still check the account role, activity and permissions. */
export function verificationAllows(user: {
  role: string;
  emailVerified: boolean;
}) {
  return user.emailVerified || !emailVerificationRequiredFor(user.role);
}

/** For queries that already restrict accounts to public roles. */
export function publicRoleVerificationFilter(verified: SQLWrapper) {
  return emailVerificationRequired()
    ? sql<boolean>`${verified}`
    : sql<boolean>`true`;
}

export function getPublicAuthPolicy() {
  return {
    emailVerificationRequired: emailVerificationRequired(),
    passwordRecoveryAvailable: emailDeliveryAvailable(),
  };
}
