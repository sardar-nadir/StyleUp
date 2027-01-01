"use client";

import {
  CommunicationList,
  NotificationItem,
  type Notification,
} from "@/components/admin/communications";
import styles from "@/components/admin/admin.module.css";
import { useAccount } from "@/components/auth/auth-controls";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import { ActionButton, ActionLink } from "@/components/ui/action";
import { Loading } from "@/components/ui/loading";

export function MemberNotifications() {
  const { account, error, retry } = useAccount();

  return (
    <MemberPage guestHeader>
      <main className={styles.main}>
        <h1>Notifications</h1>
        <div className={styles.listSpace}>
          {error ? (
            <div className={styles.message}>
              <p role="alert">{error}</p>
              <ActionButton variant="outline" onClick={retry}>
                Try again
              </ActionButton>
            </div>
          ) : account === undefined ? (
            <Loading label="Loading your notifications…" />
          ) : account === null ? (
            <div className={styles.message}>
              <p>Sign in to see your StyleUp notifications.</p>
              <ActionLink href="/login">Sign in</ActionLink>
            </div>
          ) : account.role === "ADMIN" ? (
            <ActionLink href="/admin?view=notifications" variant="outline">
              Open admin notifications
            </ActionLink>
          ) : !account.emailVerified ? (
            <p>
              StyleUp notifications are available after you verify your email.
            </p>
          ) : (
            <CommunicationList<Notification>
              path="/api/v1/notifications"
              loading="Loading your notifications…"
              empty="No notifications yet."
            >
              {(item) => <NotificationItem item={item} />}
            </CommunicationList>
          )}
        </div>
      </main>
    </MemberPage>
  );
}
