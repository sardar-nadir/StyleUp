import "server-only";

import type { z } from "zod";

import {
  appEnvSchema,
  bookingEnvSchema,
  contactEnvSchema,
  authEnvSchema,
  databaseEnvSchema,
  emailEnvSchema,
  emailVerificationEnvSchema,
  mediaEnvSchema,
  parseEnv,
  proxyEnvSchema,
  runtimeEnvSchema,
  storageEnvSchema,
} from "./schemas";

/**
 * Each group is validated the first time it is used, so `next build` and the
 * health check work without database, auth or storage secrets.
 */
function lazyEnv<T extends z.ZodType>(schema: T): () => z.output<T> {
  let cached: z.output<T> | undefined;
  return () => (cached ??= parseEnv(schema, process.env));
}

export const getRuntimeEnv = lazyEnv(runtimeEnvSchema);
export const getAppEnv = lazyEnv(appEnvSchema);
export const getAuthEnv = lazyEnv(authEnvSchema);
export const getProxyEnv = lazyEnv(proxyEnvSchema);
export const getEmailVerificationEnv = lazyEnv(emailVerificationEnvSchema);
export const getEmailEnv = lazyEnv(emailEnvSchema);
export const getContactEnv = lazyEnv(contactEnvSchema);
export const getDatabaseEnv = lazyEnv(databaseEnvSchema);
export const getStorageEnv = lazyEnv(storageEnvSchema);
export const getMediaEnv = lazyEnv(mediaEnvSchema);
export const getBookingEnv = lazyEnv(bookingEnvSchema);
