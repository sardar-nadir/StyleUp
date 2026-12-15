import "server-only";

import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import type { DbExecutor } from "@/infrastructure/db/types";
import { ConflictError, NotFoundError } from "@/shared/errors";

import type { AuthUser } from "@/modules/auth/authorization";
import { recordAudit } from "@/modules/audit/audit.service";

import type { LocationDto, PublicLocationDto } from "./locations.dto";
import {
  clearPrimary,
  countLocations,
  findLocation,
  findSuccessorPrimary,
  insertLocation,
  listLocations,
  lockProfessional,
  updateLocation,
  type LocationRow,
} from "./locations.repository";
import type {
  CreateLocationInput,
  UpdateLocationInput,
} from "./locations.schemas";
import { findProfessionalProfile } from "./professionals.repository";

/** Abuse guard, not a business rule. Counts inactive locations too (history). */
export const MAX_LOCATIONS = 10;

export function toLocationDto(row: LocationRow): LocationDto {
  return {
    id: row.id,
    label: row.label,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    city: row.city,
    region: row.region,
    postalCode: row.postalCode,
    countryCode: row.countryCode,
    latitude: row.latitude,
    longitude: row.longitude,
    isAddressPublic: row.isAddressPublic,
    isPrimary: row.isPrimary,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Active locations only; the street level only when the owner made it public. */
export function toPublicLocationDto(row: LocationRow): PublicLocationDto {
  const base: PublicLocationDto = {
    id: row.id,
    label: row.label,
    city: row.city,
    region: row.region,
    countryCode: row.countryCode,
    isPrimary: row.isPrimary,
  };
  if (!row.isAddressPublic) return base;
  return {
    ...base,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    postalCode: row.postalCode,
    latitude: row.latitude,
    longitude: row.longitude,
  };
}

async function requireProfessionalId(
  db: DbExecutor,
  user: AuthUser,
): Promise<string> {
  const profile = await findProfessionalProfile(db, user.id);
  if (!profile) throw new NotFoundError();
  return profile.id;
}

/** Maps the primary-location unique index (a lost race) to a retryable 409. */
function translate(error: unknown): never {
  const { kind } = classifyDbError(error);
  if (kind === "unique_violation" || kind === "serialization_failure") {
    throw new ConflictError("Locations changed at the same time; try again");
  }
  throw error;
}

export async function listMyLocations(user: AuthUser): Promise<LocationDto[]> {
  const db = getDb();
  const professionalId = await requireProfessionalId(db, user);
  return (await listLocations(db, professionalId)).map(toLocationDto);
}

export async function getMyLocation(
  user: AuthUser,
  id: string,
): Promise<LocationDto> {
  const db = getDb();
  const professionalId = await requireProfessionalId(db, user);
  const row = await findLocation(db, professionalId, id);
  if (!row) throw new NotFoundError();
  return toLocationDto(row);
}

export async function createMyLocation(
  user: AuthUser,
  input: CreateLocationInput,
  requestId?: string,
): Promise<LocationDto> {
  const db = getDb();
  const professionalId = await requireProfessionalId(db, user);
  try {
    return await db.transaction(async (tx) => {
      await lockProfessional(tx, professionalId);
      const counts = await countLocations(tx, professionalId);
      if (counts.total >= MAX_LOCATIONS) {
        throw new ConflictError(`At most ${MAX_LOCATIONS} locations`);
      }
      // First active location is primary; asking for primary demotes the old one.
      const isPrimary = input.isPrimary === true || counts.active === 0;
      if (isPrimary) await clearPrimary(tx, professionalId);
      const row = await insertLocation(tx, {
        professionalId,
        label: input.label,
        addressLine1: input.addressLine1 ?? null,
        addressLine2: input.addressLine2 ?? null,
        city: input.city,
        region: input.region ?? null,
        postalCode: input.postalCode ?? null,
        countryCode: input.countryCode,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        isAddressPublic: input.isAddressPublic ?? false,
        isPrimary,
      });
      await recordAudit(tx, {
        action: "professional_location.created",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "professional_location",
        resourceId: row.id,
        requestId,
        metadata: { isPrimary },
      });
      return toLocationDto(row);
    });
  } catch (error) {
    return translate(error);
  }
}

export async function updateMyLocation(
  user: AuthUser,
  id: string,
  input: UpdateLocationInput,
  requestId?: string,
): Promise<LocationDto> {
  const db = getDb();
  const professionalId = await requireProfessionalId(db, user);
  try {
    return await db.transaction(async (tx) => {
      await lockProfessional(tx, professionalId);
      const current = await findLocation(tx, professionalId, id);
      if (!current) throw new NotFoundError();

      const { isPrimary, isActive, ...rest } = input;
      if (
        !current.isActive &&
        isActive === false &&
        Object.keys(input).length === 1
      ) {
        return toLocationDto(current);
      }
      const nextActive = isActive ?? current.isActive;
      if (isPrimary && !nextActive) {
        throw new ConflictError("An inactive location cannot be primary");
      }

      const patch: Parameters<typeof updateLocation>[3] = { ...rest };
      if (isActive !== undefined) patch.isActive = isActive;
      if (isPrimary) {
        await clearPrimary(tx, professionalId, id);
        patch.isPrimary = true;
      }
      // Deactivating the primary hands the flag to the next active location.
      let successor: string | null = null;
      if (current.isPrimary && !nextActive) {
        patch.isPrimary = false;
        successor = await findSuccessorPrimary(tx, professionalId, id);
      }
      const row = await updateLocation(tx, professionalId, id, patch);
      if (!row) throw new NotFoundError();
      if (successor) {
        await updateLocation(tx, professionalId, successor, {
          isPrimary: true,
        });
      }
      // Reactivating when nothing is primary restores a primary.
      if (!current.isActive && nextActive && !row.isPrimary) {
        const counts = await countLocations(tx, professionalId);
        if (counts.active === 1) {
          const promoted = await updateLocation(tx, professionalId, id, {
            isPrimary: true,
          });
          if (promoted) {
            await recordAudit(tx, {
              action: "professional_location.updated",
              actorUserId: user.id,
              actorRole: user.role,
              resourceType: "professional_location",
              resourceId: id,
              requestId,
              metadata: {
                fields: Object.keys(input).length,
                reactivated: true,
              },
            });
            return toLocationDto(promoted);
          }
        }
      }
      await recordAudit(tx, {
        action:
          current.isActive && !nextActive
            ? "professional_location.deactivated"
            : "professional_location.updated",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "professional_location",
        resourceId: id,
        requestId,
        metadata: { fields: Object.keys(input).length },
      });
      return toLocationDto(row);
    });
  } catch (error) {
    return translate(error);
  }
}

/**
 * DELETE is a safe deactivation: the row stays so bookings and schedules that
 * reference it keep their history (the booking FK is RESTRICT anyway).
 * Idempotent.
 */
export async function deactivateMyLocation(
  user: AuthUser,
  id: string,
  requestId?: string,
): Promise<LocationDto> {
  return updateMyLocation(user, id, { isActive: false }, requestId);
}
