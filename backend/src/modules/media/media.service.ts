import "server-only";

import { verificationAllows } from "@/modules/auth/email-verification-policy";

import { isPublicPortfolioMedia } from "./portfolio-media.service";

import { createHash } from "node:crypto";

import { getMediaEnv } from "@/config/env/server";
import { getDb } from "@/infrastructure/db/client";
import type { DbExecutor } from "@/infrastructure/db/types";
import { getLogger } from "@/infrastructure/logging/logger";
import {
  getMediaStorage,
  type MediaStorage,
} from "@/infrastructure/storage/r2";
import { recordAudit, type AuditAction } from "@/modules/audit/audit.service";
import {
  assertPermission,
  assertVerified,
  type AuthUser,
} from "@/modules/auth/authorization";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  ServiceUnavailableError,
  ValidationError,
} from "@/shared/errors";

import { optimizeImage } from "./image-processing";
import {
  addCounter,
  bookingParticipantCanReadMedia,
  dueMedia,
  findMedia,
  getCounter,
  insertMedia,
  lockMediaBudget,
  mediaHasBookingReference,
  mediaIsOnLook,
  ownerHasPublicProfile,
  storageUsage,
  updateMedia,
  type MediaRow,
} from "./media.repository";
import {
  createObjectKey,
  stagingKey,
  type MediaType,
  type UploadRequest,
} from "./upload-policy";

const STAGING_GRACE_MS = 15 * 60_000;
const COMPLETE_BUFFER_MS = 60_000;
const DOWNLOAD_TTL_SECONDS = 60;
const CLEANUP_RETRY_MS = 5 * 60_000;
const month = (date: Date) => date.toISOString().slice(0, 7);
const bucket = (now: Date, event: string) => `media:${month(now)}:${event}`;

type Limits = ReturnType<typeof getMediaEnv>;

function dto(row: MediaRow) {
  return {
    id: row.id,
    purpose: row.purpose,
    status: row.status,
    visibility: row.visibility,
    contentType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
  };
}

function ownerDto(row: MediaRow) {
  return {
    ...dto(row),
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
  };
}

async function owned(tx: DbExecutor, id: string, user: AuthUser) {
  const row = await findMedia(tx, id, true);
  if (row?.ownerId !== user.id) throw new NotFoundError();
  return row;
}

function authorizeWrite(user: AuthUser) {
  assertPermission(user, "media.manage");
  assertVerified(user);
}

function checkCompletionTime(row: MediaRow, now: Date) {
  if (
    !row.uploadExpiresAt ||
    now.getTime() >=
      row.uploadExpiresAt.getTime() + STAGING_GRACE_MS - COMPLETE_BUFFER_MS
  ) {
    throw new ConflictError("Upload completion window expired");
  }
}

async function audit(
  tx: DbExecutor,
  action: AuditAction,
  row: MediaRow,
  user?: AuthUser,
  requestId?: string,
) {
  await recordAudit(tx, {
    action,
    actorUserId: user?.id,
    actorRole: user?.role,
    resourceType: "media_asset",
    resourceId: row.id,
    requestId,
    metadata: { sizeBytes: row.sizeBytes, status: row.status },
  });
}

async function chargeLocked(
  tx: DbExecutor,
  now: Date,
  limits: Limits,
  classA: number,
  classB: number,
) {
  const aKey = bucket(now, "class-a");
  const bKey = bucket(now, "class-b");
  if (
    (classA &&
      (await getCounter(tx, aKey)) + classA > limits.MEDIA_MONTHLY_CLASS_A) ||
    (classB &&
      (await getCounter(tx, bKey)) + classB > limits.MEDIA_MONTHLY_CLASS_B)
  ) {
    throw new ServiceUnavailableError("Media operation budget exhausted");
  }
  await addCounter(tx, aKey, classA);
  await addCounter(tx, bKey, classB);
}

type StorageOperation = "backend-get" | "backend-put" | "backend-delete";

async function trackStorage<T>(
  db: DbExecutor,
  clock: () => Date,
  run: (record: (operation: StorageOperation) => void) => Promise<T>,
) {
  const attempts = new Map<string, number>();
  try {
    return await run((operation) => {
      const key = bucket(clock(), operation);
      attempts.set(key, (attempts.get(key) ?? 0) + 1);
    });
  } finally {
    // The paid budget was already charged. This separate telemetry includes
    // provider failures without rolling back successful work if metrics fail.
    try {
      for (const [key, count] of attempts) await addCounter(db, key, count);
    } catch {
      getLogger().warn("Could not record media storage operation telemetry");
    }
  }
}

/**
 * Deletes the original upload once its outcome is committed, so unprocessed
 * bytes (with any metadata) do not wait for the scheduled cleanup. The row keeps
 * its staging reservation and cleanup time: the signed upload URL stays valid
 * until it expires, and the cleanup still deletes the staging key then. A
 * failure here is only logged; that cleanup is the fallback.
 */
async function discardStaging(
  objects: MediaStorage,
  key: string,
  record: (operation: StorageOperation) => void,
) {
  record("backend-delete");
  try {
    await objects.delete(stagingKey(key));
  } catch {
    getLogger().warn(
      { job: "media.complete" },
      "Could not delete the original upload; cleanup will retry",
    );
  }
}

export function createMediaService({
  database = getDb,
  storage = getMediaStorage,
  getLimits = getMediaEnv,
  clock = () => new Date(),
}: {
  database?: typeof getDb;
  storage?: () => MediaStorage;
  getLimits?: () => Limits;
  clock?: () => Date;
} = {}) {
  async function authorizeUpload(
    user: AuthUser,
    input: UploadRequest,
    requestId: string,
  ) {
    authorizeWrite(user);
    const isProfessional = user.role === "PROFESSIONAL";
    // Portfolio images are Professional-only; appointment references and
    // profile photos are Client-only and always private.
    if (
      (input.purpose === "portfolio") !== isProfessional ||
      (input.purpose !== "portfolio" && input.visibility !== "private")
    ) {
      throw new ForbiddenError();
    }

    const limits = getLimits();
    if (input.sizeBytes > limits.MEDIA_MAX_UPLOAD_BYTES) {
      throw new ValidationError([
        { path: "sizeBytes", message: "File is too large" },
      ]);
    }

    const objects = storage();
    return database().transaction(async (tx) => {
      await lockMediaBudget(tx);
      const now = clock();
      const today = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z");
      const usage = await storageUsage(tx, user.id, today);
      const daily = isProfessional
        ? limits.MEDIA_PRO_DAILY_UPLOADS
        : limits.MEDIA_CLIENT_DAILY_UPLOADS;
      if (usage.today >= daily) {
        throw new RateLimitError(
          Math.max(
            1,
            Math.ceil((today.getTime() + 86_400_000 - now.getTime()) / 1000),
          ),
        );
      }
      const reservedBytes = input.sizeBytes + limits.MEDIA_MAX_UPLOAD_BYTES;
      const cap = isProfessional
        ? limits.MEDIA_PRO_STORAGE_BYTES
        : limits.MEDIA_CLIENT_STORAGE_BYTES;
      if (usage.owner + reservedBytes > cap)
        throw new ConflictError("Media storage quota exceeded");
      if (usage.total + reservedBytes > limits.MEDIA_GLOBAL_STORAGE_BYTES) {
        throw new ServiceUnavailableError("Media storage budget exhausted");
      }

      // One estimated direct PUT and one prepaid verification GET/PUT pair.
      await chargeLocked(tx, now, limits, 2, 1);
      await addCounter(tx, bucket(now, "upload-urls"), 1);
      const key = createObjectKey(user.id, input.contentType);
      const ttl = limits.MEDIA_UPLOAD_TTL_SECONDS;
      const expiresAt = new Date(now.getTime() + ttl * 1000);
      const url = await objects.signUpload({
        key: stagingKey(key),
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        signingDate: now,
        expiresInSeconds: ttl,
      });
      const row = await insertMedia(tx, {
        ownerId: user.id,
        purpose: input.purpose,
        visibility: input.visibility,
        storageKey: key,
        mimeType: input.contentType,
        sizeBytes: input.sizeBytes,
        uploadExpiresAt: expiresAt,
        cleanupAfter: new Date(expiresAt.getTime() + STAGING_GRACE_MS),
        stagingBytes: input.sizeBytes,
        reservedBytes,
        createdAt: now,
      });
      await audit(tx, "media.authorized", row, user, requestId);
      return {
        asset: ownerDto(row),
        upload: {
          method: "PUT" as const,
          url,
          expiresAt: expiresAt.toISOString(),
          headers: { "Content-Type": input.contentType, "If-None-Match": "*" },
        },
      };
    });
  }

  async function completeUpload(user: AuthUser, id: string, requestId: string) {
    authorizeWrite(user);
    const db = database();
    const prepared = await db.transaction(async (tx) => {
      const row = await owned(tx, id, user);
      if (row.status !== "pending") return { row };
      checkCompletionTime(row, clock());
      const objects = storage();
      const limits = getLimits();
      await lockMediaBudget(tx);
      const now = clock();
      checkCompletionTime(row, now);
      if (row.verificationAttempted || month(row.createdAt) !== month(now)) {
        await chargeLocked(tx, now, limits, 1, 1);
      }
      // Commit before the network attempt, including for failed reads, writes or retries.
      await addCounter(tx, bucket(now, "verification-attempts"), 1);
      await updateMedia(tx, id, { verificationAttempted: true });
      return { row, objects, limits };
    });
    if (!prepared.objects) return ownerDto(prepared.row);
    const { objects, limits } = prepared;

    return trackStorage(db, clock, async (record) => {
      const outcome = await db.transaction(async (tx) => {
        const row = await owned(tx, id, user);
        if (row.status !== "pending") return { asset: ownerDto(row) };
        checkCompletionTime(row, clock());
        record("backend-get");
        const input = await objects.readStaging(
          stagingKey(row.storageKey),
          row.sizeBytes,
        );
        if (input.kind === "missing")
          throw new ConflictError("Upload has not arrived");

        const outputLimit = (row.reservedBytes ?? 0) - row.stagingBytes;
        const mime = row.mimeType as MediaType;
        const optimized =
          input.kind === "found" &&
          input.contentType === mime &&
          input.bytes.length === row.sizeBytes
            ? await optimizeImage(
                input.bytes,
                mime,
                limits.MEDIA_MAX_DIMENSION,
                outputLimit,
              )
            : null;
        if (!optimized) {
          const rejected = await updateMedia(tx, id, {
            status: "rejected",
            rejectionReason: "invalid_image",
          });
          await audit(tx, "media.rejected", rejected, user, requestId);
          return { asset: ownerDto(rejected), settled: row.storageKey };
        }
        const { bytes, width, height } = optimized;
        record("backend-put");
        await objects.putVerified(row.storageKey, mime, bytes);
        const verified = await updateMedia(tx, id, {
          status: "verified",
          verifiedAt: clock(),
          sizeBytes: bytes.length,
          reservedBytes: row.stagingBytes + bytes.length,
          width,
          height,
          checksumSha256: createHash("sha256").update(bytes).digest("hex"),
        });
        await audit(tx, "media.verified", verified, user, requestId);
        return { asset: ownerDto(verified), settled: row.storageKey };
      });
      // The outcome is committed, so the original upload is no longer needed.
      if (outcome.settled)
        await discardStaging(objects, outcome.settled, record);
      return outcome.asset;
    });
  }

  async function getMedia(
    user: AuthUser | null,
    id: string,
    bookingId?: string,
  ) {
    return database().transaction(async (tx) => {
      const row = await findMedia(tx, id, true);
      if (!row) throw new NotFoundError();
      const isOwner = user?.id === row.ownerId;
      if (bookingId) {
        if (
          !user ||
          !verificationAllows(user) ||
          !["CLIENT", "PROFESSIONAL"].includes(user.role) ||
          row.status !== "verified" ||
          !(await bookingParticipantCanReadMedia(tx, bookingId, id, user))
        ) {
          throw new NotFoundError();
        }
      } else if (
        !isOwner &&
        (!isPublicPortfolioMedia(row) ||
          !(await ownerHasPublicProfile(tx, row.ownerId)))
      ) {
        throw new NotFoundError();
      }
      const asset = isOwner ? ownerDto(row) : dto(row);
      if (row.status !== "verified") return { asset, download: null };

      const objects = storage();
      await lockMediaBudget(tx);
      const now = clock();
      await chargeLocked(tx, now, getLimits(), 0, 1);
      await addCounter(tx, bucket(now, "download-urls"), 1);
      const url = await objects.signDownload(
        row.storageKey,
        now,
        DOWNLOAD_TTL_SECONDS,
      );
      return {
        asset,
        download: {
          url,
          expiresAt: new Date(
            now.getTime() + DOWNLOAD_TTL_SECONDS * 1000,
          ).toISOString(),
        },
      };
    });
  }

  async function cleanOne(
    objects: MediaStorage,
    id: string,
    earlyFinal = false,
  ) {
    const db = database();
    const now = clock();
    return trackStorage(db, clock, (record) =>
      db.transaction(async (tx) => {
        const row = await findMedia(tx, id, true);
        if (!row?.cleanupAfter) return false;
        const due = row.cleanupAfter <= now;
        if (!due && !earlyFinal) return false;
        if (!due && row.status !== "deleted") return false;
        const finalBytes = (row.reservedBytes ?? 0) - row.stagingBytes;
        if (row.status !== "verified" && finalBytes > 0) {
          record("backend-delete");
          await objects.delete(row.storageKey);
        }
        if (due && row.stagingBytes > 0) {
          record("backend-delete");
          await objects.delete(stagingKey(row.storageKey));
        }
        const stagingBytes = due ? 0 : row.stagingBytes;
        const expired = row.status === "pending";
        const updated = await updateMedia(tx, id, {
          ...(expired
            ? { status: "rejected", rejectionReason: "expired" }
            : {}),
          cleanupAfter: due ? null : row.cleanupAfter,
          stagingBytes,
          reservedBytes:
            stagingBytes + (row.status === "verified" ? finalBytes : 0),
        });
        if (expired) await audit(tx, "media.expired", updated);
        return true;
      }),
    );
  }

  async function deleteMedia(user: AuthUser, id: string, requestId: string) {
    authorizeWrite(user);
    const deleted = await database().transaction(async (tx) => {
      const row = await owned(tx, id, user);
      if (await mediaHasBookingReference(tx, id)) {
        throw new ConflictError(
          "This image is retained as an appointment reference",
        );
      }
      if (row.status === "deleted" && !row.reservedBytes) return { row };
      const objects = storage();
      const now = clock();
      const updated =
        row.status === "deleted"
          ? row
          : await updateMedia(tx, id, {
              status: "deleted",
              deletedAt: now,
              cleanupAfter: row.cleanupAfter ?? now,
            });
      if (row.status !== "deleted")
        await audit(tx, "media.deleted", updated, user, requestId);
      return { row: updated, objects };
    });
    if (deleted.objects) await cleanOne(deleted.objects, id, true);
    return ownerDto(deleted.row);
  }

  async function cleanup(limit = 25) {
    const db = database();
    const objects = storage();
    const now = clock();
    const due = await dueMedia(db, now, limit);
    let cleaned = 0;
    let failed = 0;
    for (const { id } of due) {
      try {
        if (await cleanOne(objects, id)) cleaned++;
      } catch {
        failed++;
        await db.transaction(async (tx) => {
          const row = await findMedia(tx, id, true);
          if (row?.cleanupAfter && row.cleanupAfter <= now) {
            await updateMedia(tx, id, {
              cleanupAfter: new Date(now.getTime() + CLEANUP_RETRY_MS),
            });
          }
        });
      }
    }
    return { examined: due.length, cleaned, failed };
  }

  return { authorizeUpload, completeUpload, getMedia, deleteMedia, cleanup };
}

export const mediaService = createMediaService();

/**
 * True when the asset is the user's own verified profile photo, so it may be
 * set as their avatar. Any other asset, including another user's, is refused
 * without saying why. Pass `lock` inside a transaction so a concurrent delete
 * cannot slip between this check and the write that depends on it.
 */
export async function isOwnVerifiedProfilePhoto(
  db: DbExecutor,
  ownerId: string,
  id: string,
  lock = false,
) {
  const row = await findMedia(db, id, lock);
  return (
    row?.ownerId === ownerId &&
    row.purpose === "profile_photo" &&
    row.status === "verified"
  );
}

/**
 * Marks a profile photo the owner has replaced or removed as deleted, inside the
 * caller's transaction. The maintenance cleanup then removes the object and
 * releases its storage quota. Anything that is not the owner's verified profile
 * photo is left alone.
 */
export async function retireProfilePhoto(
  tx: DbExecutor,
  ownerId: string,
  id: string,
) {
  const row = await findMedia(tx, id, true);
  if (
    row?.ownerId !== ownerId ||
    row.purpose !== "profile_photo" ||
    row.status !== "verified"
  ) {
    return;
  }
  const now = new Date();
  const updated = await updateMedia(tx, id, {
    status: "deleted",
    deletedAt: now,
    cleanupAfter: row.cleanupAfter ?? now,
  });
  await recordAudit(tx, {
    action: "media.deleted",
    actorUserId: ownerId,
    actorRole: "CLIENT",
    resourceType: "media_asset",
    resourceId: updated.id,
    metadata: { sizeBytes: updated.sizeBytes, status: updated.status },
  });
}

/**
 * True when the asset is the professional's own verified public portfolio
 * image, the only kind a professional profile photo may be. Discovery and the
 * public profile read the photo under the same policy.
 */
export async function isOwnPublicPortfolioImage(
  db: DbExecutor,
  ownerId: string,
  id: string,
  lock = false,
) {
  const row = await findMedia(db, id, lock);
  return row?.ownerId === ownerId && isPublicPortfolioMedia(row);
}

/**
 * Retires a professional photo the owner replaced or removed, unless a Look
 * shows it or an appointment keeps it as a reference. Runs inside the
 * caller's transaction; the maintenance cleanup then frees the storage.
 */
export async function retireUnusedPortfolioImage(
  tx: DbExecutor,
  ownerId: string,
  id: string,
) {
  const row = await findMedia(tx, id, true);
  if (
    row?.ownerId !== ownerId ||
    !isPublicPortfolioMedia(row) ||
    (await mediaIsOnLook(tx, id)) ||
    (await mediaHasBookingReference(tx, id))
  ) {
    return;
  }
  const now = new Date();
  const updated = await updateMedia(tx, id, {
    status: "deleted",
    deletedAt: now,
    cleanupAfter: row.cleanupAfter ?? now,
  });
  await recordAudit(tx, {
    action: "media.deleted",
    actorUserId: ownerId,
    actorRole: "PROFESSIONAL",
    resourceType: "media_asset",
    resourceId: updated.id,
    metadata: { sizeBytes: updated.sizeBytes, status: updated.status },
  });
}
