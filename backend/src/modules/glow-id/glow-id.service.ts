import "server-only";

import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { InternalError, NotFoundError } from "@/shared/errors";

import { publicProfileUrl } from "@/server/urls";

import { generateGlowId } from "./glow-id.generator";
import type { GlowIdDto } from "./glow-id.dto";
import { GLOW_ID_MAX_LENGTH } from "./glow-id.policy";
import {
  findActiveOwner,
  findGlowIdByUserId,
  findTakenGlowIds,
  insertGlowIdIfFree,
} from "./glow-id.repository";

const MAX_ATTEMPTS = 8;

/**
 * Returns the user's GlowID, creating it if needed. Idempotent and safe under
 * concurrency: the unique indexes decide, never a check-then-insert.
 *   - same user racing: the loser's insert does nothing and the next read finds the winner's row;
 *   - value collision: the insert does nothing, the user still has none, and we retry with a new value.
 * Immutability afterwards is enforced by the `glow_ids_protect` trigger.
 */
export async function ensureGlowId(
  db: DbExecutor,
  userId: string,
): Promise<string> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const existing = await findGlowIdByUserId(db, userId);
    if (existing) return existing;
    const candidate = generateGlowId();
    if (await insertGlowIdIfFree(db, userId, candidate)) return candidate;
  }
  throw new InternalError({
    internalMessage: `could not allocate a GlowID after ${MAX_ATTEMPTS} attempts`,
  });
}

export async function getMyGlowId(userId: string): Promise<GlowIdDto | null> {
  const glowId = await findGlowIdByUserId(getDb(), userId);
  return glowId ? { glowId, shareUrl: publicProfileUrl(glowId) } : null;
}

/** Resolves a public identifier to an active account, or 404. Does not say why. */
export async function resolveActiveGlowId(glowId: string) {
  const owner = await findActiveOwner(getDb(), glowId);
  if (!owner) throw new NotFoundError();
  return owner;
}

/** Advisory only. The unique constraint decides the claim during registration. */
export async function checkGlowIdAvailability(glowId: string) {
  const db = getDb();
  if (!(await findTakenGlowIds(db, [glowId])).has(glowId)) {
    return { glowId, available: true, suggestions: [] };
  }

  const candidates = Array.from({ length: 10 }, (_, index) => {
    const suffix = `-${index + 2}`;
    return glowId.slice(0, GLOW_ID_MAX_LENGTH - suffix.length) + suffix;
  });
  const taken = await findTakenGlowIds(db, candidates);
  return {
    glowId,
    available: false,
    suggestions: candidates
      .filter((candidate) => !taken.has(candidate))
      .slice(0, 3),
  };
}

export async function claimGlowId(
  db: DbExecutor,
  userId: string,
  glowId: string,
) {
  if ((await findTakenGlowIds(db, [glowId])).has(glowId)) return false;
  return insertGlowIdIfFree(db, userId, glowId);
}
