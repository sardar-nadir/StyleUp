import "server-only";

import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import { ConflictError, NotFoundError } from "@/shared/errors";

import type { AuthUser } from "@/modules/auth/authorization";
import { recordAudit } from "@/modules/audit/audit.service";
import {
  getWorldRow,
  worldHasCapability,
} from "@/modules/worlds/worlds.service";

import type { ProfessionalWorldDto } from "./locations.dto";
import { findProfessionalProfile } from "./professionals.repository";
import {
  deleteMembership,
  findMembership,
  insertMembership,
  listMemberships,
} from "./world-membership.repository";

type MembershipRow = Awaited<ReturnType<typeof listMemberships>>[number];

const toDto = (row: MembershipRow): ProfessionalWorldDto => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  capabilities: { booking: row.bookingEnabled, content: row.contentEnabled },
  joinedAt: row.joinedAt.toISOString(),
});

async function requireProfessionalId(user: AuthUser): Promise<string> {
  const profile = await findProfessionalProfile(getDb(), user.id);
  if (!profile) throw new NotFoundError();
  return profile.id;
}

export async function listMyWorlds(
  user: AuthUser,
): Promise<ProfessionalWorldDto[]> {
  const professionalId = await requireProfessionalId(user);
  return (await listMemberships(getDb(), professionalId)).map(toDto);
}

/**
 * A professional can join a world that is open for work: booking or content
 * enabled in `beauty_worlds` (data, never hardcoded). Waitlist-only worlds
 * are joined through the waitlist instead. Idempotent: `created` is true for
 * exactly one concurrent caller.
 */
export async function joinWorld(
  user: AuthUser,
  slug: string,
  requestId?: string,
): Promise<{ world: ProfessionalWorldDto; created: boolean }> {
  const db = getDb();
  const professionalId = await requireProfessionalId(user);
  return db.transaction(async (tx) => {
    const world = await getWorldRow(slug, tx);
    if (
      !worldHasCapability(world, "booking") &&
      !worldHasCapability(world, "content")
    ) {
      throw new ConflictError(
        "This Beauty World is not open to professionals yet",
      );
    }
    const created = await insertMembership(tx, professionalId, world.id);
    if (created) {
      await recordAudit(tx, {
        action: "professional_world.joined",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "professional_world",
        resourceId: world.id,
        requestId,
        metadata: { world: world.slug },
      });
    }
    const row = await findMembership(tx, professionalId, world.id);
    if (!row) throw new ConflictError("Membership changed; try again");
    return { world: toDto(row), created };
  });
}

/**
 * Leaves a world. 404 when not a member. Refused with 409 while services or
 * Looks still reference the membership (composite foreign keys).
 */
export async function leaveWorld(
  user: AuthUser,
  worldId: string,
  requestId?: string,
): Promise<void> {
  const professionalId = await requireProfessionalId(user);
  try {
    await getDb().transaction(async (tx) => {
      const removed = await deleteMembership(tx, professionalId, worldId);
      if (!removed) throw new NotFoundError();
      await recordAudit(tx, {
        action: "professional_world.left",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "professional_world",
        resourceId: worldId,
        requestId,
      });
    });
  } catch (error) {
    const { kind } = classifyDbError(error);
    if (kind === "foreign_key_violation" || kind === "restrict_violation") {
      throw new ConflictError(
        "Remove or move this world's services and Looks before leaving it",
      );
    }
    throw error;
  }
}
