"use client";

import dynamic from "next/dynamic";
import { useId, useState } from "react";

import panel from "@/components/ui/header-panel.module.css";
import { Loading } from "@/components/ui/loading";

import styles from "./notification-bell.module.css";

const NotificationList = dynamic(
  () => import("./notification-list").then((module) => module.NotificationList),
  { loading: () => <Loading label="Loading your notifications…" /> },
);

/**
 * The header's bell and the panel it drops down. The browser's own popover
 * closes it on Escape or a press outside, and hands focus back to the bell.
 * The list is read afresh each time it opens.
 */
export function NotificationBell() {
  const id = useId();
  const [open, setOpen] = useState(false);

  // Nothing here leaves the page, so unsaved edits need no warning.
  return (
    <div data-stays>
      <button
        type="button"
        className={styles.bell}
        popoverTarget={id}
        aria-label="Notifications"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" />
        </svg>
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        className={`${panel.panel} ${styles.list}`}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        <h2 id={`${id}-title`}>Notifications</h2>
        {open && <NotificationList />}
      </div>
    </div>
  );
}
