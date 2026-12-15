import "server-only";

import pino, { type DestinationStream, type Logger } from "pino";

import { getRuntimeEnv } from "@/config/env/server";

import { serializeError } from "./serialize-error";

const SENSITIVE_KEYS = [
  "password",
  "newPassword",
  "currentPassword",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "secret",
  "authorization",
  '["x-styleup-proxy"]',
  "cookie",
  '["set-cookie"]',
  "email",
  "phone",
];

/** Redaction is a backstop for the top three levels; do not log whole objects. */
const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => {
  const suffix = key.startsWith("[") ? key : `.${key}`;
  return [key, `*${suffix}`, `*.*${suffix}`];
});

/**
 * Without an explicit message, pino copies `error.message` into `msg`, which
 * would bypass the error serializer.
 */
function needsMessage(first: unknown, message: unknown): boolean {
  if (message !== undefined || typeof first !== "object" || first === null) {
    return false;
  }
  return first instanceof Error || "err" in first;
}

export function createLogger(
  level: string,
  destination?: DestinationStream,
): Logger {
  return pino(
    {
      level,
      base: undefined,
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
      hooks: {
        logMethod(args, method) {
          const [first, message] = args as unknown[];
          return method.apply(
            this,
            needsMessage(first, message) ? [first, "error"] : args,
          );
        },
      },
      serializers: {
        err: (error: unknown) => serializeError(error),
        error: (error: unknown) => serializeError(error),
      },
    },
    destination,
  );
}

let logger: Logger | undefined;

export function getLogger(): Logger {
  return (logger ??= createLogger(getRuntimeEnv().LOG_LEVEL));
}
