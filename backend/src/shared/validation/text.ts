import { z } from "zod";

// Control characters (except tab/newline where allowed) and bidi overrides have
// no place in names or bios and enable spoofing.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/u;

/** Trimmed single-line text, 1..max characters, no control characters. */
export const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Required")
    .max(max, `At most ${max} characters`)
    .refine((v) => !CONTROL.test(v) && !/[\r\n]/.test(v), "Invalid characters");

/** Multi-line text up to `max` characters. Empty string becomes null. */
export const multiLineOrNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .refine((v) => !CONTROL.test(v), "Invalid characters")
    .transform((v) => (v === "" ? null : v))
    .nullable();

/** Single-line text up to `max`; empty string becomes null. */
export const singleLineOrNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .refine((v) => !CONTROL.test(v) && !/[\r\n]/.test(v), "Invalid characters")
    .transform((v) => (v === "" ? null : v))
    .nullable();
