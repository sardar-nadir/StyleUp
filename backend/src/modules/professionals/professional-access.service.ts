import "server-only";

import type { DbExecutor } from "@/infrastructure/db/types";
import { ConflictError, NotFoundError } from "@/shared/errors";

import { listLocations } from "./locations.repository";
import {
  findProfessionalProfile,
  findPublicProfessional,
} from "./professionals.repository";

export async function requirePublicProfessional(
  db: DbExecutor,
  identifier: string,
) {
  const profile = await findPublicProfessional(db, identifier);
  if (!profile) throw new NotFoundError();
  return profile;
}

export async function requireProfessionalProfile(
  db: DbExecutor,
  userId: string,
  options?: { forUpdate?: boolean },
) {
  const profile = await findProfessionalProfile(db, userId, options);
  if (!profile) throw new NotFoundError();
  return profile;
}

export async function requireScheduleLocations(
  db: DbExecutor,
  professionalId: string,
  locationIds: readonly string[],
  { active = true } = {},
) {
  if (!locationIds.length) return;
  const locations = await listLocations(db, professionalId);
  for (const id of locationIds) {
    const location = locations.find((row) => row.id === id.toLowerCase());
    if (!location) throw new NotFoundError();
    if (active && !location.isActive)
      throw new ConflictError("Location is inactive");
  }
}
