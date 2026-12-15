import { z } from "zod";

import { singleLine } from "@/shared/validation/text";

import { publicRoleSchema } from "@/modules/auth/auth.schemas";

/** PATCH /users/me. Email, role, status and verification are not editable here. */
export const updateMeSchema = z.strictObject({ name: singleLine(100) });

/** POST /users/me/onboarding. Only a role a person may choose for themselves. */
export const onboardingSchema = z.strictObject({
  accountType: publicRoleSchema,
});
