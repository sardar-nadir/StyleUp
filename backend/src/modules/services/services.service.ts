import "server-only";

import { z } from "zod";

import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import type { DbExecutor } from "@/infrastructure/db/types";
import { recordAudit } from "@/modules/audit/audit.service";
import type { AuthUser } from "@/modules/auth/authorization";
import { requireProfessionalProfile } from "@/modules/professionals/professional-access.service";
import { requireWorldCapability } from "@/modules/worlds/worlds.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import { ConflictError, NotFoundError } from "@/shared/errors";

import type { PublicServiceDto, ServiceDto } from "./services.dto";
import {
  findService,
  insertService,
  listServices,
  updateService,
  type ServiceRow,
} from "./services.repository";
import type {
  CreateServiceInput,
  UpdateServiceInput,
} from "./services.schemas";

function publicDto(row: ServiceRow): PublicServiceDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    world: { slug: row.worldSlug, name: row.worldName },
    priceMinor: row.priceMinor,
    currency: row.currency,
    durationMinutes: row.durationMinutes,
  };
}

function ownerDto(row: ServiceRow): ServiceDto {
  return {
    ...publicDto(row),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function listProfessionalServices(
  db: DbExecutor,
  professionalId: string,
  query: { limit: number; cursor?: string },
  publicOnly = false,
) {
  const after = query.cursor
    ? decodeCursor(query.cursor, z.tuple([z.uuid()]))[0]
    : undefined;
  const rows = await listServices(
    db,
    professionalId,
    query.limit + 1,
    after,
    publicOnly,
  );
  return buildPage(rows, query.limit, (row) => encodeCursor([row.id]));
}

export async function listMyServices(
  user: AuthUser,
  query: { limit: number; cursor?: string },
) {
  const db = getDb();
  const { id } = await requireProfessionalProfile(db, user.id);
  const { items, nextCursor } = await listProfessionalServices(db, id, query);
  return { items: items.map(ownerDto), nextCursor };
}

export async function getMyService(user: AuthUser, serviceId: string) {
  const db = getDb();
  const { id } = await requireProfessionalProfile(db, user.id);
  const row = await findService(db, id, serviceId);
  if (!row) throw new NotFoundError();
  return ownerDto(row);
}

export async function getPublicService(
  db: DbExecutor,
  professionalId: string,
  serviceId: string,
) {
  const row = await findService(db, professionalId, serviceId, true);
  if (!row) throw new NotFoundError();
  return publicDto(row);
}

export async function listPublicServices(
  db: DbExecutor,
  professionalId: string,
  query: { limit: number; cursor?: string },
) {
  const { items, nextCursor } = await listProfessionalServices(
    db,
    professionalId,
    query,
    true,
  );
  return { items: items.map(publicDto), nextCursor };
}

export async function createMyService(
  user: AuthUser,
  input: CreateServiceInput,
  requestId: string,
) {
  return getDb().transaction(async (tx) => {
    const { id } = await requireProfessionalProfile(tx, user.id, {
      forUpdate: true,
    });
    const { world: slug, ...fields } = input;
    const world = await requireWorldCapability(slug, "booking", tx);
    try {
      const row = await insertService(tx, {
        ...fields,
        professionalId: id,
        worldId: world.id,
      });
      await recordAudit(tx, {
        action: "professional_service.created",
        actorUserId: user.id,
        actorRole: user.role,
        resourceType: "professional_service",
        resourceId: row.id,
        requestId,
        metadata: {
          priceMinor: row.priceMinor,
          currency: row.currency,
          durationMinutes: row.durationMinutes,
          isActive: row.isActive,
        },
      });
      return ownerDto({ ...row, worldName: world.name, worldSlug: world.slug });
    } catch (error) {
      if (
        classifyDbError(error).constraint === "services_professional_world_fkey"
      ) {
        throw new ConflictError(
          "Join this Beauty World before creating services",
        );
      }
      throw error;
    }
  });
}

export async function updateMyService(
  user: AuthUser,
  serviceId: string,
  patch: UpdateServiceInput,
  requestId: string,
) {
  return getDb().transaction(async (tx) => {
    const { id } = await requireProfessionalProfile(tx, user.id, {
      forUpdate: true,
    });
    const current = await findService(tx, id, serviceId);
    if (!current) throw new NotFoundError();
    if (
      !current.isActive &&
      patch.isActive === false &&
      Object.keys(patch).length === 1
    ) {
      return ownerDto(current);
    }
    if (patch.isActive ?? current.isActive) {
      await requireWorldCapability(current.worldSlug, "booking", tx);
    }
    const row = await updateService(tx, id, serviceId, patch);
    if (!row) throw new NotFoundError();
    await recordAudit(tx, {
      action:
        row.isActive === current.isActive
          ? "professional_service.updated"
          : row.isActive
            ? "professional_service.activated"
            : "professional_service.deactivated",
      actorUserId: user.id,
      actorRole: user.role,
      resourceType: "professional_service",
      resourceId: row.id,
      requestId,
      metadata: {
        priceMinor: row.priceMinor,
        previousPriceMinor: current.priceMinor,
        currency: row.currency,
        previousCurrency: current.currency,
        durationMinutes: row.durationMinutes,
        previousDurationMinutes: current.durationMinutes,
        isActive: row.isActive,
      },
    });
    return ownerDto({
      ...row,
      worldSlug: current.worldSlug,
      worldName: current.worldName,
    });
  });
}
