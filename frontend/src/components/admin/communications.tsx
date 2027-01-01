"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Feedback, useSubmit } from "@/components/auth/auth-controls";
import { ActionButton } from "@/components/ui/action";
import { Loading } from "@/components/ui/loading";
import { errorMessage, RequestError, write } from "@/lib/styleup-api";

import { adminDate, useAdminQuery } from "./admin-api";
import styles from "./admin.module.css";

type Contact = {
  id: string;
  topic: string;
  role: string | null;
  name: string | null;
  email: string | null;
  message: string;
  createdAt: string;
};

export type Notification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
};
type SentNotification = Notification & { recipientCount: number };

const topics: Record<string, string> = {
  idea: "Idea",
  problem: "Problem",
  question: "Question",
  partnership: "Partnership",
  praise: "Kind words",
};
const roles: Record<string, string> = {
  client: "Client",
  professional: "Professional",
  curious: "Curious visitor",
};

export function CommunicationList<T extends { id: string }>({
  path,
  loading,
  empty,
  children,
}: {
  path: `/api/${string}`;
  loading: string;
  empty: string;
  children: (item: T) => ReactNode;
}) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [revision, setRevision] = useState(0);
  const section = useRef<HTMLDivElement>(null);
  const cursor = cursors.at(-1);
  const paging = new URLSearchParams({ limit: "15" });
  if (cursor) paging.set("cursor", cursor);
  const result = useAdminQuery<{
    data: T[];
    meta: { nextCursor: string | null };
  }>(`${path}?${paging}`, revision);

  function go(next: (string | undefined)[]) {
    section.current?.focus();
    setCursors(next);
    setRevision((current) => current + 1);
  }

  return (
    <div className={styles.directory} ref={section} tabIndex={-1}>
      {result.status === "loading" ? (
        <Loading label={loading} />
      ) : result.status === "error" ? (
        <div className={styles.message}>
          <p role="alert">
            {errorMessage(result.error, "We couldn’t load these messages.")}
          </p>
          <ActionButton
            variant="outline"
            onClick={() => setRevision((current) => current + 1)}
          >
            Try again
          </ActionButton>
        </div>
      ) : (
        <>
          {result.data.data.length ? (
            <ul className={styles.communicationRows} role="list">
              {result.data.data.map((item) => (
                <li key={item.id}>{children(item)}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.message} role="status">
              {empty}
            </p>
          )}
          {(cursors.length > 1 || result.data.meta.nextCursor) && (
            <nav className={styles.pagination} aria-label="Message pages">
              <ActionButton
                variant="outline"
                disabled={cursors.length === 1}
                onClick={() => go(cursors.slice(0, -1))}
              >
                Previous
              </ActionButton>
              <span aria-live="polite">Page {cursors.length}</span>
              <ActionButton
                variant="outline"
                disabled={!result.data.meta.nextCursor}
                onClick={() => {
                  const next = result.data.meta.nextCursor;
                  if (next) go([...cursors, next]);
                }}
              >
                Next
              </ActionButton>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function ReceivedDate({ value }: { value: string }) {
  return <time dateTime={value}>{adminDate.format(new Date(value))}</time>;
}

export function ContactInbox() {
  return (
    <>
      <h1>Contact inbox</h1>
      <p className={styles.intro}>
        Read messages submitted through StyleUp’s contact page.
      </p>
      <div className={styles.listSpace}>
        <CommunicationList<Contact>
          path="/api/v1/admin/contact"
          loading="Loading contact messages…"
          empty="No contact messages yet."
        >
          {(item) => (
            <details className={styles.thread}>
              <summary>
                <span className={styles.threadTitle}>
                  <strong>{topics[item.topic] ?? "Message"}</strong>
                  <span>{item.name || item.email || "Anonymous visitor"}</span>
                </span>
                <ReceivedDate value={item.createdAt} />
              </summary>
              <div className={styles.threadBody}>
                {item.role && (
                  <p className={styles.messageMeta}>{roles[item.role]}</p>
                )}
                <p className={styles.messageText}>{item.message}</p>
                {item.email && (
                  <p className={styles.messageMeta}>
                    Reply to{" "}
                    <a
                      href={`mailto:${encodeURIComponent(item.email).replace("%40", "@")}`}
                    >
                      {item.email}
                    </a>
                  </p>
                )}
              </div>
            </details>
          )}
        </CommunicationList>
      </div>
    </>
  );
}

export function NotificationItem({
  item,
  recipients,
}: {
  item: Notification;
  recipients?: number;
}) {
  return (
    <article className={styles.notificationItem}>
      <div className={styles.notificationTitle}>
        <h3>{item.title}</h3>
        <ReceivedDate value={item.createdAt} />
      </div>
      <p className={styles.messageText}>{item.message}</p>
      {recipients !== undefined && (
        <p className={styles.messageMeta}>
          {recipients.toLocaleString("en-US")}{" "}
          {recipients === 1 ? "recipient" : "recipients"}
        </p>
      )}
    </article>
  );
}

export function NotificationCenter() {
  const composer = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<{
    idempotencyKey: string;
    title: string;
    message: string;
  }>();
  const [sentVersion, setSentVersion] = useState(0);
  const task = useSubmit(true);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    const message = String(fields.get("message") ?? "").trim();
    if (title.length < 3 || message.length < 10) {
      task.setError(
        "Enter a title of at least 3 characters and a message of at least 10 characters.",
      );
      return;
    }
    const idempotencyKey =
      draft?.title === title && draft.message === message
        ? draft.idempotencyKey
        : crypto.randomUUID();
    setDraft({ idempotencyKey, title, message });
    task.setError("");
    task.setStatus("");
    dialog.current?.showModal();
  }

  function send() {
    if (!draft) return;
    void task.run(async () => {
      try {
        const { data } = await write<{ data: { recipientCount: number } }>(
          "/api/v1/admin/notifications",
          draft,
        );
        dialog.current?.close();
        composer.current?.reset();
        setDraft(undefined);
        setSentVersion((current) => current + 1);
        task.setStatus(
          `Notification sent to ${data.recipientCount.toLocaleString("en-US")} verified ${data.recipientCount === 1 ? "member" : "members"}.`,
        );
      } catch (error) {
        if (
          error instanceof RequestError &&
          error.serverMessage ===
            "No verified members can receive this notification"
        ) {
          task.setError("There are no eligible verified members to notify.");
          return;
        }
        throw error;
      }
    }, "We couldn’t send this notification. Try again.");
  }

  return (
    <>
      <h1>Notifications</h1>
      <p className={styles.intro}>
        Send an in-app announcement to active, email-verified clients and
        professionals.
      </p>
      <form className={styles.compose} ref={composer} onSubmit={review}>
        <h2>New notification</h2>
        <div className={styles.reasonField}>
          <label htmlFor="notification-title">Title</label>
          <input
            id="notification-title"
            name="title"
            required
            minLength={3}
            maxLength={100}
          />
        </div>
        <div className={styles.reasonField}>
          <label htmlFor="notification-message">Message</label>
          <textarea
            id="notification-message"
            name="message"
            required
            rows={4}
            minLength={10}
            maxLength={2000}
          />
        </div>
        <Feedback error={task.error} status={task.status} />
        <ActionButton variant="ink" type="submit">
          Review notification
        </ActionButton>
      </form>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="review-notification"
        onCancel={(event) => {
          if (task.pending) event.preventDefault();
        }}
      >
        <h2 id="review-notification">Send notification?</h2>
        <p className={styles.messageMeta}>
          This will appear in Notifications for all eligible members.
        </p>
        <div className={styles.reviewPreview}>
          <strong>{draft?.title}</strong>
          <p className={styles.messageText}>{draft?.message}</p>
        </div>
        <Feedback error={task.error} />
        <div className={styles.dialogActions}>
          <ActionButton
            variant="outline"
            disabled={task.pending}
            onClick={() => {
              task.setError("");
              dialog.current?.close();
            }}
          >
            Keep editing
          </ActionButton>
          <ActionButton disabled={task.pending} onClick={send}>
            {task.pending ? "Sending…" : "Send notification"}
          </ActionButton>
        </div>
      </dialog>
      <section
        className={styles.sentSection}
        aria-labelledby="sent-notifications"
      >
        <h2 id="sent-notifications">Sent notifications</h2>
        <CommunicationList<SentNotification>
          key={sentVersion}
          path="/api/v1/admin/notifications"
          loading="Loading sent notifications…"
          empty="No notifications sent yet."
        >
          {(item) => (
            <NotificationItem item={item} recipients={item.recipientCount} />
          )}
        </CommunicationList>
      </section>
    </>
  );
}
