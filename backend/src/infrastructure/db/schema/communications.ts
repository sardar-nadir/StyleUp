import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";

// Cursor timestamps retain the same precision as their ISO representation.
const receivedAt = () =>
  timestamp({ withTimezone: true, precision: 3 }).notNull().defaultNow();

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    topic: text().notNull(),
    role: text(),
    message: text().notNull(),
    name: text(),
    email: text(),
    createdAt: receivedAt(),
  },
  (table) => [
    index("contact_messages_received_idx").on(
      table.createdAt.desc(),
      table.id.desc(),
    ),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey(),
    senderId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text().notNull(),
    message: text().notNull(),
    createdAt: receivedAt(),
  },
  (table) => [
    index("notifications_created_idx").on(
      table.createdAt.desc(),
      table.id.desc(),
    ),
  ],
);

export const notificationRecipients = pgTable(
  "notification_recipients",
  {
    notificationId: uuid()
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.notificationId, table.userId] }),
    index("notification_recipients_user_idx").on(
      table.userId,
      table.notificationId,
    ),
  ],
);
