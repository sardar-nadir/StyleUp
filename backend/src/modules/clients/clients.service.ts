import "server-only";

import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { NotFoundError, ValidationError } from "@/shared/errors";

import { getMyGlowId } from "@/modules/glow-id/glow-id.service";
import { clientHistory } from "@/modules/bookings/bookings.service";
import {
  isOwnVerifiedProfilePhoto,
  retireProfilePhoto,
} from "@/modules/media/media.service";
import { mediaAccessPath } from "@/modules/media/portfolio-media.service";
import { resolveWorldIds } from "@/modules/worlds/worlds.service";
import { publicProfileUrl } from "@/server/urls";

import type { ClientProfileDto, PublicClientProfileDto } from "./clients.dto";
import {
  findClientProfile,
  findPublicClientProfile,
  insertClientProfileIfAbsent,
  listClientWorldSlugs,
  replaceClientWorlds,
  updateClientProfile,
  type ClientProfileRow,
} from "./clients.repository";
import type { UpdateClientProfileInput } from "./clients.schemas";

/** Used by identity provisioning, inside its transaction. Idempotent. */
export async function ensureClientProfile(
  db: DbExecutor,
  user: { id: string; name: string },
): Promise<void> {
  await insertClientProfileIfAbsent(db, {
    userId: user.id,
    displayName: user.name.trim().slice(0, 80) || "StyleUp member",
  });
}

async function toDto(
  row: ClientProfileRow,
  userId: string,
  verified: boolean,
): Promise<ClientProfileDto> {
  const glow = await getMyGlowId(userId);
  if (!glow) throw new NotFoundError();
  return {
    glowId: glow.glowId,
    displayName: row.displayName,
    bio: row.bio,
    city: row.city,
    isPublic: row.isPublic,
    shareUrl: glow.shareUrl,
    // A photo the owner deleted afterwards is no longer shown.
    avatar:
      row.avatarMediaId &&
      (await isOwnVerifiedProfilePhoto(getDb(), userId, row.avatarMediaId))
        ? {
            mediaId: row.avatarMediaId,
            accessUrl: mediaAccessPath(row.avatarMediaId),
          }
        : null,
    worlds: await listClientWorldSlugs(getDb(), row.id),
    history: {
      available: verified,
      items: verified
        ? (await clientHistory(getDb(), userId, { limit: 5 })).items
        : [],
    },
  };
}

export async function getMyClientProfile(
  userId: string,
  verified: boolean,
): Promise<ClientProfileDto> {
  const row = await findClientProfile(getDb(), userId);
  if (!row) throw new NotFoundError();
  return toDto(row, userId, verified);
}

export async function updateMyClientProfile(
  userId: string,
  patch: UpdateClientProfileInput,
): Promise<ClientProfileDto> {
  const { worlds, ...fields } = patch;
  const row = await getDb().transaction(async (tx) => {
    // Lock the profile so concurrent edits of the world set serialise.
    const current = await findClientProfile(tx, userId, true);
    if (!current) throw new NotFoundError();
    if (
      fields.avatarMediaId &&
      !(await isOwnVerifiedProfilePhoto(tx, userId, fields.avatarMediaId, true))
    ) {
      throw new ValidationError([
        {
          path: "avatarMediaId",
          message: "Use a verified profile photo you uploaded",
        },
      ]);
    }
    // A replaced or removed photo is retired so its storage is released.
    if (
      fields.avatarMediaId !== undefined &&
      current.avatarMediaId &&
      current.avatarMediaId !== fields.avatarMediaId
    ) {
      await retireProfilePhoto(tx, userId, current.avatarMediaId);
    }
    if (worlds) {
      await replaceClientWorlds(
        tx,
        current.id,
        await resolveWorldIds(worlds, tx),
      );
    }
    return Object.keys(fields).length
      ? await updateClientProfile(tx, userId, fields)
      : current;
  });
  if (!row) throw new NotFoundError();
  return toDto(row, userId, true);
}

export async function getPublicClientProfile(
  userId: string,
  glowId: string,
): Promise<PublicClientProfileDto> {
  const row = await findPublicClientProfile(getDb(), userId);
  // Private and missing profiles look identical.
  if (!row) throw new NotFoundError();
  return {
    type: "CLIENT",
    glowId,
    displayName: row.displayName,
    bio: row.bio,
    city: row.city,
    shareUrl: publicProfileUrl(glowId),
  };
}
