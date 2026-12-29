"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { loadPage, pagesVersion, recallPage } from "@/lib/page-cache";
import { errorMessage, RequestError } from "@/lib/styleup-api";

import page from "@/components/glowfeed/glowfeed.module.css";
import { useSignedIn } from "@/components/landing/use-signed-in";

import styles from "./booking.module.css";

/** The time the screen opened, fixed for its lifetime so renders stay pure. */
export function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}

export type Remote<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "missing" }
  | { status: "error"; message: string };

/**
 * Loads data for a key, aborting stale requests. A 404 is its own state, so a
 * screen can say the thing is unavailable rather than broken.
 *
 * With `keep`, a screen opened before in this tab shows its last copy at once
 * and is refreshed quietly; leaving midway doesn't cancel the load. Leave it
 * out where the data fills a form.
 */
export function useRemote<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
  fallback: string,
  keep?: string,
) {
  // The key counts too: after a saved change it asks for the emptied copy again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kept = useMemo(() => recallPage<T>(keep), [keep, key]);
  const [state, setState] = useState<{ key: string | null; value: Remote<T> }>({
    key: null,
    value: { status: "loading" },
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    const asked = pagesVersion();
    const loaded = keep
      ? loadPage(keep, () => load(new AbortController().signal))
      : load(controller.signal);
    loaded.then(
      (data) => {
        if (controller.signal.aborted) return;
        // Something was saved meanwhile, so this answer may predate it.
        if (keep && asked !== pagesVersion()) return setAttempt((n) => n + 1);
        setState({ key, value: { status: "ready", data } });
      },
      (cause) => {
        if (controller.signal.aborted) return;
        const gone = cause instanceof RequestError && cause.status === 404;
        // A failed refresh doesn't take away a screen that already works.
        if (!gone && recallPage(keep) !== undefined) return;
        setState({
          key,
          value: gone
            ? { status: "missing" }
            : { status: "error", message: errorMessage(cause, fallback) },
        });
      },
    );
    return () => controller.abort();
    // `load` is rebuilt each render; the key names what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const value: Remote<T> =
    state.key === key
      ? state.value
      : kept !== undefined
        ? { status: "ready", data: kept }
        : { status: "loading" };
  return [value, () => setAttempt((n) => n + 1)] as const;
}

export function ErrorBox({
  message,
  retry,
  action = "Try again",
}: {
  message: string;
  retry?: () => void;
  action?: string;
}) {
  return (
    <div className={styles.error} role="alert">
      <p>{message}</p>
      {retry && (
        <button type="button" className={styles.outline} onClick={retry}>
          {action}
        </button>
      )}
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.back} aria-label={label}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </Link>
  );
}

/** The way back above a page: a small arrow and where it goes. */
export function PageBack({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={page.back}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M10 3 5 8l5 5" />
      </svg>
      {label}
    </Link>
  );
}

/** The way back to GlowFeed, for the members who can open it. */
export function GlowFeedBack() {
  return useSignedIn().signedIn ? (
    <PageBack href="/glowfeed" label="GlowFeed" />
  ) : null;
}

/** Where to go from a page that isn't there: GlowFeed, or home for visitors. */
export function ElsewhereLink() {
  return useSignedIn().signedIn ? (
    <Link href="/glowfeed" className={styles.primary}>
      Open GlowFeed
    </Link>
  ) : (
    <Link href="/" className={styles.primary}>
      Go to StyleUp
    </Link>
  );
}

/** Six World colours in an arc: the StyleUp mark for a finished step. */
export function WorldDots() {
  return (
    <span className={styles.dots} aria-hidden="true">
      {["hair", "nails", "makeup", "skin", "eyes", "body"].map((world) => (
        <span key={world} data-world-dot={world} />
      ))}
    </span>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className={styles.notice}>{children}</p>;
}
