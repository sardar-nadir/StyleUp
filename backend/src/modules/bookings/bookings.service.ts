import "server-only";

import { verificationAllows } from "@/modules/auth/email-verification-policy";

import { createHash } from "node:crypto";
import { z } from "zod";
import { getBookingEnv } from "@/config/env/server";
import { getDb } from "@/infrastructure/db/client";
import { classifyDbError } from "@/infrastructure/db/errors";
import type { DbExecutor } from "@/infrastructure/db/types";
import { recordAudit } from "@/modules/audit/audit.service";
import {
  assertPermission,
  assertVerified,
  type AuthUser,
} from "@/modules/auth/authorization";
import {
  bookingRange,
  findTargetSlots,
  listBookableTargets,
} from "@/modules/availability/booking-availability.service";
import { isPublicPortfolioMedia } from "@/modules/media/portfolio-media.service";
import { requirePublicProfessional } from "@/modules/professionals/professional-access.service";
import {
  buildPage,
  decodeCursor,
  encodeCursor,
} from "@/server/http/pagination";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

import { pendingExpiresAt } from "./booking-expiry";
import {
  bookingHistory,
  bookingImages,
  expiredBookings,
  findBookingByKey,
  findBookingClients,
  findBookingProfessionals,
  findParticipantBooking,
  findReferenceLook,
  findServiceOwner,
  insertBooking,
  insertBookingImages,
  insertHistory,
  listParticipantBookings,
  lockBookingAccounts,
  lockBookingKey,
  lockBookingProfessional,
  lockReferenceImages,
  updateBooking,
  type BookingRow,
} from "./bookings.repository";
import type { BookingInput, BookingsQuery } from "./bookings.schemas";

const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);
const EXPIRED = "reservation_expired";
const snapshot = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;

type BookingProfessional = {
  glowId: string;
  slug: string;
  displayName: string;
};

type BookingClient = { glowId: string; displayName: string };
type People = {
  professionals: Map<string, BookingProfessional>;
  clients: Map<string, BookingClient>;
};

/** Both participants' public identity, so each side sees who the visit is with. */
async function peopleOf(db: DbExecutor, rows: BookingRow[]): Promise<People> {
  const professionals = await findBookingProfessionals(db, [
    ...new Set(rows.map((row) => row.professionalId)),
  ]);
  const clients = await findBookingClients(db, [
    ...new Set(rows.map((row) => row.clientUserId)),
  ]);
  return {
    professionals: new Map(
      professionals.map(({ id, ...professional }) => [id, professional]),
    ),
    clients: new Map(clients.map(({ userId, ...client }) => [userId, client])),
  };
}

/** A client gets the street address only once the visit is confirmed. */
const ADDRESS_STATUSES: BookingRow["status"][] = [
  "confirmed",
  "completed",
  "no_show",
];

function locationFor(row: BookingRow, viewer: AuthUser) {
  if (!row.locationId) return null;
  const location = { id: row.locationId, ...row.locationSnapshot };
  return viewer.role === "PROFESSIONAL" || ADDRESS_STATUSES.includes(row.status)
    ? location
    : { ...location, addressLine1: null, addressLine2: null, postalCode: null };
}

function dto(row: BookingRow, people: People, viewer: AuthUser) {
  const booking = {
    id: row.id,
    status: row.status,
    professionalId: row.professionalId,
    professional: people.professionals.get(row.professionalId) ?? null,
    client: people.clients.get(row.clientUserId) ?? null,
    worldId: row.worldId,
    service: {
      id: row.serviceId,
      name: row.serviceName,
      durationMinutes: row.serviceDurationMinutes,
      priceMinor: row.priceMinor,
      currency: row.currency,
    },
    location: locationFor(row, viewer),
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
  };
  return {
    ...booking,
    clientUserId: row.clientUserId,
    lookId: row.lookId,
    pendingExpiresAt:
      row.status === "pending" ? deadline(row).toISOString() : null,
    clientNote: row.clientNote,
    cancellationReason: row.cancellationReason,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelledByUserId: row.cancelledByUserId,
  };
}

function deadline(row: BookingRow) {
  return (
    row.pendingExpiresAt ??
    pendingExpiresAt(
      row.createdAt,
      row.startsAt,
      getBookingEnv().BOOKING_PENDING_EXPIRY_HOURS,
    )
  );
}

async function detail(tx: DbExecutor, row: BookingRow, viewer: AuthUser) {
  const images = await bookingImages(tx, row.id);
  const history = await bookingHistory(tx, row.id);
  return {
    ...dto(row, await peopleOf(tx, [row]), viewer),
    references: images.map(
      ({ mediaId, position, lookId, lookTitleSnapshot }) => ({
        mediaId,
        position,
        lookId,
        lookTitle: lookTitleSnapshot,
        accessUrl: `/api/v1/bookings/${row.id}/references/${mediaId}`,
      }),
    ),
    history: history.map(
      ({ fromStatus, toStatus, changedByUserId, reason, createdAt }) => ({
        fromStatus,
        toStatus,
        changedByUserId,
        reason,
        createdAt: createdAt.toISOString(),
      }),
    ),
  };
}

async function event(
  tx: DbExecutor,
  row: BookingRow,
  fromStatus: BookingRow["status"] | null,
  actor?: AuthUser,
  requestId?: string,
) {
  await insertHistory(tx, {
    bookingId: row.id,
    fromStatus,
    toStatus: row.status,
    changedByUserId: actor?.id ?? null,
    reason: row.cancellationReason,
  });
  await recordAudit(tx, {
    action:
      fromStatus === null
        ? "booking.created"
        : actor
          ? "booking.status_changed"
          : "booking.expired",
    actorUserId: actor?.id,
    actorRole: actor?.role,
    resourceType: "booking",
    resourceId: row.id,
    requestId,
    metadata: { fromStatus, status: row.status },
  });
}

async function expire(
  tx: DbExecutor,
  rows: BookingRow[],
  now: Date,
  requestId?: string,
) {
  for (const row of rows) {
    const updated = await updateBooking(tx, row.id, {
      status: "cancelled",
      cancelledAt: now,
      cancellationReason: EXPIRED,
      cancelledByUserId: null,
    });
    await event(tx, updated, "pending", undefined, requestId);
  }
}

function manage(user: AuthUser) {
  assertPermission(user, "bookings.manage");
  assertVerified(user);
}

async function referenceImages(
  tx: DbExecutor,
  input: BookingInput,
  user: AuthUser,
  professionalId: string,
  worldId: string,
) {
  const origin = input.lookPublicId
    ? await findReferenceLook(tx, input.lookPublicId, input.serviceId, true)
    : undefined;
  if (
    input.lookPublicId &&
    (!origin ||
      origin.professionalId !== professionalId ||
      origin.worldId !== worldId)
  ) {
    throw new NotFoundError("Bookable Look not found");
  }
  const chosen =
    input.referenceLookPublicId === input.lookPublicId
      ? origin
      : input.referenceLookPublicId
        ? await findReferenceLook(
            tx,
            input.referenceLookPublicId,
            undefined,
            true,
          )
        : undefined;
  if (input.referenceLookPublicId && (!chosen || chosen.worldId !== worldId)) {
    throw new ValidationError([
      {
        path: "referenceLookPublicId",
        message: "Use a visible Look in this Beauty World",
      },
    ]);
  }
  const looks = [
    ...new Map(
      [origin, chosen].flatMap((look) =>
        look ? [[look.mediaId, look] as const] : [],
      ),
    ).values(),
  ];
  const count = looks.length + input.referenceMediaIds.length;
  if (count > 5)
    throw new ValidationError([
      {
        path: "referenceMediaIds",
        message: "Use at most five total references including Looks",
      },
    ]);
  const ids = [
    ...looks.map((look) => look.mediaId),
    ...input.referenceMediaIds,
  ];
  const images = count ? await lockReferenceImages(tx, ids) : [];
  const byId = new Map(images.map((image) => [image.id, image]));
  for (const look of looks) {
    const image = byId.get(look.mediaId);
    if (
      !image ||
      image.ownerId !== look.ownerId ||
      !isPublicPortfolioMedia(image)
    ) {
      throw new ConflictError("Look image is no longer available");
    }
  }
  for (const id of input.referenceMediaIds) {
    const image = byId.get(id);
    if (
      !image ||
      image.ownerId !== user.id ||
      image.status !== "verified" ||
      image.purpose !== "appointment_reference" ||
      image.visibility !== "private"
    ) {
      throw new ValidationError([
        {
          path: "referenceMediaIds",
          message: "Use verified private reference images you own",
        },
      ]);
    }
  }
  const references = [
    ...looks.map((look) => ({
      mediaId: look.mediaId,
      lookId: look.id,
      lookTitleSnapshot: look.title,
    })),
    ...input.referenceMediaIds.map((mediaId) => ({
      mediaId,
      lookId: null,
      lookTitleSnapshot: null,
    })),
  ];
  return { origin, references };
}

function asFingerprint(input: BookingInput) {
  // Fixed field order keeps semantically identical requests replayable.
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.serviceId,
        input.locationId,
        input.startsAt,
        input.lookPublicId,
        input.referenceLookPublicId,
        input.referenceMediaIds,
        input.clientNote,
      ]),
    )
    .digest("hex");
}

export async function createBooking(
  user: AuthUser,
  input: BookingInput,
  key: string,
  requestId: string,
) {
  assertPermission(user, "bookings.create");
  assertVerified(user);
  const fingerprint = asFingerprint(input);
  try {
    return await getDb().transaction(async (tx) => {
      await lockBookingKey(tx, user.id, key);
      const prior = await findBookingByKey(tx, user.id, key);
      if (prior) {
        if (prior.requestFingerprint !== fingerprint)
          throw new ConflictError(
            "Idempotency-Key was already used for a different booking",
          );
        return { created: false, booking: await detail(tx, prior, user) };
      }
      const professionalId = await findServiceOwner(tx, input.serviceId);
      if (!professionalId) throw new NotFoundError();
      const ownerId = await lockBookingProfessional(tx, professionalId);
      if (!ownerId) throw new NotFoundError();
      const people = await lockBookingAccounts(tx, [user.id, ownerId]);
      if (
        !people.some(
          (person) =>
            person.id === user.id &&
            person.status === "active" &&
            person.role === "CLIENT" &&
            verificationAllows({
              role: person.role,
              emailVerified: person.verified,
            }),
        )
      ) {
        throw new ForbiddenError();
      }
      const [target] = await listBookableTargets(tx, [professionalId], {
        serviceIds: [input.serviceId],
        locationId: input.locationId,
        limit: 1,
      });
      if (!target)
        throw new ConflictError(
          "This service or location is no longer bookable",
        );
      const now = new Date();
      const startsAt = new Date(input.startsAt);
      const policy = bookingRange(now);
      if (startsAt.getTime() < policy.from || startsAt <= now)
        throw new ConflictError("Appointment start is too soon");
      if (startsAt.getTime() >= policy.to)
        throw new ConflictError(
          "Appointment start is outside the booking horizon",
        );
      const endsAt = new Date(
        startsAt.getTime() + target.durationMinutes * 60_000,
      );
      await expire(
        tx,
        await expiredBookings(
          tx,
          now,
          getBookingEnv().BOOKING_PENDING_EXPIRY_HOURS,
          {
            professionalId,
            from: startsAt,
            to: endsAt,
            limit: 150,
          },
        ),
        now,
        requestId,
      );
      const [slot] = await findTargetSlots(
        tx,
        [target],
        now,
        startsAt.getTime(),
        startsAt.getTime() + 1,
        1,
      );
      if (!slot)
        throw new ConflictError("This appointment time is no longer available");
      const { origin, references } = await referenceImages(
        tx,
        input,
        user,
        professionalId,
        target.worldId,
      );
      const reservedAt = new Date();
      const expires = pendingExpiresAt(
        reservedAt,
        startsAt,
        policy.pendingHours,
      );
      if (
        startsAt.getTime() < bookingRange(reservedAt).from ||
        expires <= reservedAt
      )
        throw new ConflictError("Appointment start is too soon");
      const { id: locationId, ...location } = target.location;
      const row = await insertBooking(tx, {
        clientUserId: user.id,
        professionalId,
        serviceId: target.serviceId,
        worldId: target.worldId,
        locationId,
        locationSnapshot: { ...location, timezone: target.timezone },
        lookId: origin?.id,
        startsAt,
        endsAt,
        pendingExpiresAt: expires,
        serviceName: target.name,
        serviceDurationMinutes: target.durationMinutes,
        priceMinor: target.priceMinor,
        currency: target.currency,
        clientNote: input.clientNote,
        idempotencyKey: key,
        requestFingerprint: fingerprint,
      });
      await insertBookingImages(
        tx,
        references.map((reference, position) => ({
          ...reference,
          position,
          bookingId: row.id,
        })),
      );
      await event(tx, row, null, user, requestId);
      return { created: true, booking: await detail(tx, row, user) };
    });
  } catch (error) {
    if (classifyDbError(error).constraint === "bookings_no_overlap") {
      throw new ConflictError("This appointment time is no longer available");
    }
    throw error;
  }
}

export type BookingAction = "confirm" | "cancel" | "complete" | "no-show";
const nextStatus = {
  confirm: "confirmed",
  cancel: "cancelled",
  complete: "completed",
  "no-show": "no_show",
} as const;

export async function changeBooking(
  user: AuthUser,
  id: string,
  action: BookingAction,
  reason: string | null,
  requestId: string,
  expectedStatus?: "pending" | "confirmed",
) {
  manage(user);
  if (action !== "cancel" && user.role !== "PROFESSIONAL")
    throw new ForbiddenError();
  const result = await getDb().transaction(async (tx) => {
    const current = await findParticipantBooking(tx, user, id, true);
    if (!current) throw new NotFoundError();
    const now = new Date();
    if (current.status === "pending" && deadline(current) <= now) {
      await expire(tx, [current], now, requestId);
      return null;
    }
    const beforeStart = now < current.startsAt;
    const valid =
      action === "cancel"
        ? beforeStart &&
          (current.status === "pending" || current.status === "confirmed") &&
          (!expectedStatus || current.status === expectedStatus)
        : action === "confirm"
          ? beforeStart && current.status === "pending"
          : current.status === "confirmed" && now >= current.endsAt;
    if (!valid)
      throw new ConflictError(
        "This booking cannot make that status change now",
      );
    const updated = await updateBooking(tx, id, {
      status: nextStatus[action],
      cancelledAt: action === "cancel" ? now : null,
      cancelledByUserId: action === "cancel" ? user.id : null,
      cancellationReason: action === "cancel" ? reason : null,
    });
    await event(tx, updated, current.status, user, requestId);
    return detail(tx, updated, user);
  });
  if (!result) throw new ConflictError("The pending reservation expired");
  return result;
}

export async function getBooking(user: AuthUser, id: string) {
  manage(user);
  return getDb().transaction(async (tx) => {
    const row = await findParticipantBooking(tx, user, id, false);
    if (!row) throw new NotFoundError();
    return detail(tx, row, user);
  }, snapshot);
}

export async function listBookings(user: AuthUser, query: BookingsQuery) {
  manage(user);
  return getDb().transaction(
    (tx) => listBookingPage(tx, user, query),
    snapshot,
  );
}

async function listBookingPage(
  db: DbExecutor,
  user: AuthUser,
  query: BookingsQuery,
) {
  const after = query.cursor
    ? decodeCursor(query.cursor, cursorSchema)
    : undefined;
  const rows = await listParticipantBookings(
    db,
    user,
    query,
    new Date(),
    getBookingEnv().BOOKING_PENDING_EXPIRY_HOURS,
    after,
  );
  const page = buildPage(rows, query.limit, (row) =>
    encodeCursor([row.cursorTime, row.booking.id]),
  );
  const people = await peopleOf(
    db,
    page.items.map(({ booking }) => booking),
  );
  return {
    items: page.items.map(({ booking }) => dto(booking, people, user)),
    nextCursor: page.nextCursor,
  };
}

export function clientHistory(
  db: DbExecutor,
  userId: string,
  query: Omit<BookingsQuery, "status" | "view">,
) {
  return listBookingPage(
    db,
    { id: userId, role: "CLIENT", emailVerified: true },
    { ...query, status: "completed", view: "past" },
  );
}

export function getClientHistory(
  userId: string,
  query: Omit<BookingsQuery, "status" | "view">,
) {
  return getDb().transaction(
    (tx) => clientHistory(tx, userId, query),
    snapshot,
  );
}

export async function expirePendingBookings(limit: number) {
  return getDb().transaction(async (tx) => {
    const now = new Date();
    const rows = await expiredBookings(
      tx,
      now,
      getBookingEnv().BOOKING_PENDING_EXPIRY_HOURS,
      { limit },
    );
    await expire(tx, rows, now);
    return rows.length;
  });
}

export function getBookingEntry(
  selector: { identifier: string } | { lookPublicId: string },
  serviceId: string,
) {
  return getDb().transaction(async (tx) => {
    const look =
      "lookPublicId" in selector
        ? await findReferenceLook(tx, selector.lookPublicId, serviceId, false)
        : undefined;
    const professionalId =
      "identifier" in selector
        ? (await requirePublicProfessional(tx, selector.identifier)).id
        : look?.professionalId;
    if (!professionalId) throw new NotFoundError();
    const targets = await listBookableTargets(tx, [professionalId], {
      serviceIds: [serviceId],
      requireWeeklyHours: true,
      limit: 10,
    });
    const target = targets[0];
    if (!target || (look && look.worldId !== target.worldId))
      throw new NotFoundError();
    const now = new Date();
    const { from, to } = bookingRange(now);
    const slots = await findTargetSlots(tx, targets, now, from, to, 1);
    const nextStart = Math.min(...slots.map(({ start }) => start));
    return {
      serviceId,
      lookPublicId: "lookPublicId" in selector ? selector.lookPublicId : null,
      professional: {
        glowId: target.glowId,
        slug: target.slug,
        displayName: target.displayName,
        timezone: target.timezone,
      },
      world: target.world,
      name: target.name,
      durationMinutes: target.durationMinutes,
      priceMinor: target.priceMinor,
      currency: target.currency,
      locations: targets.map(
        ({ location: { id, label, city, countryCode } }) => ({
          id,
          label,
          city,
          countryCode,
        }),
      ),
      nextAvailableAt: slots.length ? new Date(nextStart).toISOString() : null,
    };
  }, snapshot);
}
