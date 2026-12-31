import { z } from "zod";

import { USER_ROLES, USER_STATUSES } from "@/infrastructure/db/schema/enums";
import { paginationQuerySchema } from "@/server/http/pagination";
import { multiLineOrNull, singleLine } from "@/shared/validation/text";

const instant = z.iso.datetime({ offset: true });
export const adminUsersQuerySchema = paginationQuerySchema
  .extend({
    q: singleLine(120).pipe(z.string().min(2)).optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    from: instant.optional(),
    to: instant.optional(),
  })
  .strict()
  .refine(({ from, to }) => !from || !to || Date.parse(from) < Date.parse(to), {
    path: ["to"],
    message: "Use an increasing registration date range",
  });

export const adminUserParams = z.strictObject({ userId: z.uuid() });
export const adminDisableSchema = z.strictObject({
  reason: multiLineOrNull(500).optional(),
});
export const adminReactivateSchema = z.strictObject({});
export type AdminUsersQuery = z.output<typeof adminUsersQuerySchema>;
