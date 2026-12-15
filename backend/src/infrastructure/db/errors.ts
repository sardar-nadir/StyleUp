/**
 * Classifies PostgreSQL errors by SQLSTATE so services can turn constraint
 * violations into the right AppError (409, 422, ...) without leaking driver
 * messages. Drizzle wraps driver errors, so the cause chain is searched.
 */
export type DbErrorKind =
  | "unique_violation"
  | "foreign_key_violation"
  | "check_violation"
  | "not_null_violation"
  | "exclusion_violation"
  | "restrict_violation"
  | "serialization_failure"
  | "deadlock"
  | "unknown";

const KINDS: Record<string, DbErrorKind> = {
  "23505": "unique_violation",
  "23503": "foreign_key_violation",
  "23514": "check_violation",
  "23502": "not_null_violation",
  "23P01": "exclusion_violation",
  "23001": "restrict_violation",
  "40001": "serialization_failure",
  "40P01": "deadlock",
};

export interface ClassifiedDbError {
  kind: DbErrorKind;
  /** The violated constraint's name, when PostgreSQL reports one. */
  constraint?: string;
}

export function classifyDbError(error: unknown): ClassifiedDbError {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const { code, constraint } = current as {
      code?: unknown;
      constraint?: unknown;
    };
    const kind = typeof code === "string" ? KINDS[code] : undefined;
    if (kind) {
      return {
        kind,
        ...(typeof constraint === "string" ? { constraint } : {}),
      };
    }
    current = current.cause;
  }
  return { kind: "unknown" };
}
