import { z } from "zod";

import { paginationQuerySchema } from "@/server/http/pagination";

export const waitlistEmailSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
});

export const adminWaitlistQuerySchema = paginationQuerySchema.strict();

export const waitlistEmailCursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
