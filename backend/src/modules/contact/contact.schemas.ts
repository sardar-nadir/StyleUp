import { z } from "zod";

export const CONTACT_ROLES = ["client", "professional", "curious"] as const;
export const CONTACT_TOPICS = [
  "idea",
  "problem",
  "question",
  "partnership",
  "praise",
] as const;

/** Removes control characters, so nothing a visitor types can break a line it is placed on. */
const singleLine = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim())
    .pipe(z.string().max(max));

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const contactMessageSchema = z.strictObject({
  topic: z.enum(CONTACT_TOPICS),
  role: z.enum(CONTACT_ROLES).optional(),
  message: z
    .string()
    .trim()
    .min(10, "Write at least 10 characters")
    .max(2000)
    .refine((value) => !value.includes("\0")),
  name: z.preprocess(emptyToUndefined, singleLine(80).optional()),
  email: z.preprocess(
    emptyToUndefined,
    z.string().trim().toLowerCase().pipe(z.email().max(254)).optional(),
  ),
  /** Hidden from people; a filled value marks an automated submission. */
  website: z.string().max(200).optional(),
});

export type ContactMessage = z.output<typeof contactMessageSchema>;
