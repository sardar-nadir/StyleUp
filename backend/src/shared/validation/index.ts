import type { z } from "zod";

import { ValidationError } from "../errors";

/**
 * Use for untrusted input only. A raw ZodError that reaches the route handler
 * is treated as a server bug (500), so internal data shapes are never echoed.
 */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
