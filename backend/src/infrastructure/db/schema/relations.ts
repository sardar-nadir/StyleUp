/**
 * Drizzle relational-query relations. These describe joins for `db.query`; the
 * actual foreign keys live on the tables. Only relations that queries will use
 * are declared.
 */
import { relations } from "drizzle-orm";

import { auditLogs } from "./audit";
import { accounts, sessions, users } from "./auth";
import { bookingReferences, bookings, bookingStatusHistory } from "./bookings";
import { clientProfiles, glowIds, professionalProfiles } from "./identity";
import { lookMedia, looks, lookServices } from "./looks";
import { mediaAssets } from "./media";
import { availabilityExceptions, workingHours } from "./scheduling";
import { professionalLocations, services } from "./services";
import {
  beautyWorlds,
  clientWorlds,
  professionalWorlds,
  worldWaitlist,
} from "./worlds";

export const usersRelations = relations(users, ({ one, many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  glowId: one(glowIds, { fields: [users.id], references: [glowIds.userId] }),
  clientProfile: one(clientProfiles, {
    fields: [users.id],
    references: [clientProfiles.userId],
  }),
  professionalProfile: one(professionalProfiles, {
    fields: [users.id],
    references: [professionalProfiles.userId],
  }),
  mediaAssets: many(mediaAssets),
  bookings: many(bookings),
  waitlistEntries: many(worldWaitlist),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const glowIdsRelations = relations(glowIds, ({ one }) => ({
  user: one(users, { fields: [glowIds.userId], references: [users.id] }),
}));

export const clientProfilesRelations = relations(
  clientProfiles,
  ({ one, many }) => ({
    user: one(users, {
      fields: [clientProfiles.userId],
      references: [users.id],
    }),
    avatar: one(mediaAssets, {
      fields: [clientProfiles.avatarMediaId],
      references: [mediaAssets.id],
    }),
    worlds: many(clientWorlds),
  }),
);

export const clientWorldsRelations = relations(clientWorlds, ({ one }) => ({
  client: one(clientProfiles, {
    fields: [clientWorlds.clientId],
    references: [clientProfiles.id],
  }),
  world: one(beautyWorlds, {
    fields: [clientWorlds.worldId],
    references: [beautyWorlds.id],
  }),
}));

export const professionalProfilesRelations = relations(
  professionalProfiles,
  ({ one, many }) => ({
    user: one(users, {
      fields: [professionalProfiles.userId],
      references: [users.id],
    }),
    avatar: one(mediaAssets, {
      fields: [professionalProfiles.avatarMediaId],
      references: [mediaAssets.id],
    }),
    worlds: many(professionalWorlds),
    locations: many(professionalLocations),
    services: many(services),
    looks: many(looks),
    workingHours: many(workingHours),
    availabilityExceptions: many(availabilityExceptions),
    bookings: many(bookings),
  }),
);

export const beautyWorldsRelations = relations(beautyWorlds, ({ many }) => ({
  professionals: many(professionalWorlds),
  clients: many(clientWorlds),
  waitlist: many(worldWaitlist),
}));

export const professionalWorldsRelations = relations(
  professionalWorlds,
  ({ one }) => ({
    professional: one(professionalProfiles, {
      fields: [professionalWorlds.professionalId],
      references: [professionalProfiles.id],
    }),
    world: one(beautyWorlds, {
      fields: [professionalWorlds.worldId],
      references: [beautyWorlds.id],
    }),
  }),
);

export const worldWaitlistRelations = relations(worldWaitlist, ({ one }) => ({
  world: one(beautyWorlds, {
    fields: [worldWaitlist.worldId],
    references: [beautyWorlds.id],
  }),
  user: one(users, { fields: [worldWaitlist.userId], references: [users.id] }),
}));

export const professionalLocationsRelations = relations(
  professionalLocations,
  ({ one }) => ({
    professional: one(professionalProfiles, {
      fields: [professionalLocations.professionalId],
      references: [professionalProfiles.id],
    }),
  }),
);

export const servicesRelations = relations(services, ({ one, many }) => ({
  professional: one(professionalProfiles, {
    fields: [services.professionalId],
    references: [professionalProfiles.id],
  }),
  world: one(beautyWorlds, {
    fields: [services.worldId],
    references: [beautyWorlds.id],
  }),
  looks: many(lookServices),
}));

export const mediaAssetsRelations = relations(mediaAssets, ({ one }) => ({
  owner: one(users, { fields: [mediaAssets.ownerId], references: [users.id] }),
}));

export const looksRelations = relations(looks, ({ one, many }) => ({
  professional: one(professionalProfiles, {
    fields: [looks.professionalId],
    references: [professionalProfiles.id],
  }),
  world: one(beautyWorlds, {
    fields: [looks.worldId],
    references: [beautyWorlds.id],
  }),
  media: many(lookMedia),
  services: many(lookServices),
}));

export const lookMediaRelations = relations(lookMedia, ({ one }) => ({
  look: one(looks, { fields: [lookMedia.lookId], references: [looks.id] }),
  media: one(mediaAssets, {
    fields: [lookMedia.mediaId],
    references: [mediaAssets.id],
  }),
}));

export const lookServicesRelations = relations(lookServices, ({ one }) => ({
  look: one(looks, { fields: [lookServices.lookId], references: [looks.id] }),
  service: one(services, {
    fields: [lookServices.serviceId],
    references: [services.id],
  }),
}));

export const workingHoursRelations = relations(workingHours, ({ one }) => ({
  professional: one(professionalProfiles, {
    fields: [workingHours.professionalId],
    references: [professionalProfiles.id],
  }),
  location: one(professionalLocations, {
    fields: [workingHours.locationId],
    references: [professionalLocations.id],
  }),
}));

export const availabilityExceptionsRelations = relations(
  availabilityExceptions,
  ({ one }) => ({
    professional: one(professionalProfiles, {
      fields: [availabilityExceptions.professionalId],
      references: [professionalProfiles.id],
    }),
    location: one(professionalLocations, {
      fields: [availabilityExceptions.locationId],
      references: [professionalLocations.id],
    }),
  }),
);

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  client: one(users, {
    fields: [bookings.clientUserId],
    references: [users.id],
    relationName: "booking_client",
  }),
  professional: one(professionalProfiles, {
    fields: [bookings.professionalId],
    references: [professionalProfiles.id],
  }),
  service: one(services, {
    fields: [bookings.serviceId],
    references: [services.id],
  }),
  world: one(beautyWorlds, {
    fields: [bookings.worldId],
    references: [beautyWorlds.id],
  }),
  location: one(professionalLocations, {
    fields: [bookings.locationId],
    references: [professionalLocations.id],
  }),
  look: one(looks, { fields: [bookings.lookId], references: [looks.id] }),
  references: many(bookingReferences),
  history: many(bookingStatusHistory),
}));

export const bookingReferencesRelations = relations(
  bookingReferences,
  ({ one }) => ({
    booking: one(bookings, {
      fields: [bookingReferences.bookingId],
      references: [bookings.id],
    }),
    media: one(mediaAssets, {
      fields: [bookingReferences.mediaId],
      references: [mediaAssets.id],
    }),
    look: one(looks, {
      fields: [bookingReferences.lookId],
      references: [looks.id],
    }),
  }),
);

export const bookingStatusHistoryRelations = relations(
  bookingStatusHistory,
  ({ one }) => ({
    booking: one(bookings, {
      fields: [bookingStatusHistory.bookingId],
      references: [bookings.id],
    }),
    changedBy: one(users, {
      fields: [bookingStatusHistory.changedByUserId],
      references: [users.id],
    }),
  }),
);

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, {
    fields: [auditLogs.actorUserId],
    references: [users.id],
  }),
}));
