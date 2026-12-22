"use client";

import { useEffect, useState } from "react";

import { request } from "@/lib/styleup-api";

import { Feedback, useSubmit } from "./auth-controls";
import styles from "./auth.module.css";

type WaitlistEmail = {
  id: string;
  email: string;
  world: { name: string };
  joinedAt: string;
};

type WaitlistPage = {
  data: WaitlistEmail[];
  meta: { nextCursor: string | null };
};

const formatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function AdminWaitlist() {
  const [entries, setEntries] = useState<WaitlistEmail[]>();
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const task = useSubmit(true);

  useEffect(() => {
    const controller = new AbortController();
    request<WaitlistPage>("/api/v1/admin/waitlist", {
      signal: controller.signal,
    }).then(
      (page) => {
        if (controller.signal.aborted) return;
        setEntries(page.data);
        setCursor(page.meta.nextCursor);
      },
      () => {
        if (!controller.signal.aborted) setLoadError(true);
      },
    );
    return () => controller.abort();
  }, []);

  function loadMore() {
    void task.run(async () => {
      const path = cursor
        ? (`/api/v1/admin/waitlist?cursor=${encodeURIComponent(cursor)}` as const)
        : "/api/v1/admin/waitlist";
      const page = await request<WaitlistPage>(path);
      setEntries((current) => [...(current ?? []), ...page.data]);
      setCursor(page.meta.nextCursor);
      setLoadError(false);
    }, "We couldn’t load the waitlist. Try again.");
  }

  return (
    <section
      className={styles.checklist}
      aria-labelledby="admin-waitlist-heading"
    >
      <h2 id="admin-waitlist-heading">Beauty World waitlist emails</h2>
      {entries ? (
        entries.length ? (
          <ul className={styles.waitlistEntries}>
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.email}</strong>
                  <span>{entry.world.name}</span>
                </div>
                <time dateTime={entry.joinedAt}>
                  {formatter.format(new Date(entry.joinedAt))}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p>No email signups yet.</p>
        )
      ) : (
        !loadError && <p role="status">Loading waitlist emails…</p>
      )}
      <Feedback
        error={
          task.error || (loadError ? "We couldn’t load the waitlist." : "")
        }
      />
      {(cursor || loadError) && (
        <button
          type="button"
          className={styles.textButton}
          onClick={loadMore}
          disabled={task.pending}
        >
          {task.pending ? "Loading…" : entries ? "Load more" : "Try again"}
        </button>
      )}
    </section>
  );
}
