"use client";

import {
  CommunicationList,
  NotificationItem,
  type Notification,
} from "@/components/admin/communications";

export function NotificationList() {
  return (
    <CommunicationList<Notification>
      path="/api/v1/notifications"
      loading="Loading your notifications…"
      empty="No notifications yet."
    >
      {(item) => <NotificationItem item={item} />}
    </CommunicationList>
  );
}
