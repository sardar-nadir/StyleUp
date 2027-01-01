import { z } from "zod";

export const sendNotificationSchema = z.strictObject({
  idempotencyKey: z.uuid(),
  title: z
    .string()
    .trim()
    .min(3)
    .max(100)
    .refine((value) => !/[\r\n]/.test(value) && !value.includes("\0")),
  message: z
    .string()
    .trim()
    .min(10)
    .max(2000)
    .refine((value) => !value.includes("\0")),
});

export type SendNotification = z.output<typeof sendNotificationSchema>;
