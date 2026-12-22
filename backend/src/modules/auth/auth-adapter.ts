import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import {
  accounts,
  rateLimits,
  sessions,
  users,
  verifications,
} from "@/infrastructure/db/schema";
import type { Database, DbExecutor } from "@/infrastructure/db/types";

const transactionContext = new AsyncLocalStorage<DbExecutor>();

export function getAuthTransaction() {
  return transactionContext.getStore();
}

/** Run app writes in the same transaction that Better Auth opens. */
export function createAuthAdapter(db: Database) {
  const transaction: Database["transaction"] = (run, config) =>
    db.transaction((tx) => transactionContext.run(tx, () => run(tx)), config);
  const transactionalDb = new Proxy(db, {
    get(target, property, receiver) {
      return property === "transaction"
        ? transaction
        : Reflect.get(target, property, receiver);
    },
  });

  return drizzleAdapter(transactionalDb, {
    provider: "pg",
    transaction: true,
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      rateLimit: rateLimits,
    },
  });
}
