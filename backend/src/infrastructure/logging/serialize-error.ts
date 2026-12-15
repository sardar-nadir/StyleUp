/**
 * Error serializer for logs. Database errors carry user data: Drizzle puts the
 * bound parameters in the message and Postgres puts row values in `detail`.
 * Only an allow-list of properties is copied.
 */
const MAX_CAUSE_DEPTH = 5;

export interface SerializedError {
  name: string;
  message: string;
  code?: string;
  stack?: string;
  cause?: SerializedError;
}

function isQueryError(error: Error): boolean {
  return "query" in error && "params" in error;
}

export function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) {
    return { name: "NonError", message: `Thrown value: ${typeof error}` };
  }

  const message = isQueryError(error) ? "Database query failed" : error.message;

  // Strip the original message from the stack before keeping the frames.
  const frames = error.stack
    ?.replace(error.message, "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .join("\n");

  const code = (error as { code?: unknown }).code;

  return {
    name: error.name,
    message,
    ...(typeof code === "string" ? { code } : {}),
    ...(frames ? { stack: frames } : {}),
    ...(error.cause !== undefined && depth < MAX_CAUSE_DEPTH
      ? { cause: serializeError(error.cause, depth + 1) }
      : {}),
  };
}
