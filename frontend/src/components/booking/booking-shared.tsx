"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { ProTabs } from "@/components/studio/pro-tabs";
import { keepPage, pagesVersion, recallPage } from "@/lib/page-cache";
import { errorMessage, ownGlowIdPath, RequestError } from "@/lib/styleup-api";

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
 * and is refreshed quietly. Leave it out where the data fills a form.
 */
export function useRemote<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<T>,
  fallback: string,
  keep?: string,
) {
  const kept = useMemo(() => recallPage<T>(keep), [keep]);
  const [state, setState] = useState<{ key: string | null; value: Remote<T> }>({
    key: null,
    value: { status: "loading" },
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    const asked = pagesVersion();
    load(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        if (keep) {
          // Something was saved meanwhile, so this answer may predate it.
          if (asked !== pagesVersion()) return setAttempt((n) => n + 1);
          keepPage(keep, data);
        }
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

const TABS = [
  { href: "/glowfeed", label: "GlowFeed", icon: "feed" },
  { href: "/explore", label: "Explore", icon: "explore" },
  { href: "/bookings", label: "Booking", icon: "booking" },
  { href: "/glowid", label: "GlowID", icon: "glowid" },
] as const;

function TabIcon({ name }: { name: (typeof TABS)[number]["icon"] }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "feed")
    return (
      <svg {...common}>
        <rect x="5" y="9" width="14" height="11" rx="2" />
        <path d="M7 6h10M9 3h6" />
      </svg>
    );
  if (name === "explore")
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4 4" />
      </svg>
    );
  if (name === "booking")
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M8 3v4M16 3v4M8.5 13l2.5 2.5 4.5-5" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c1.2-3.6 3.9-5.5 7-5.5s5.8 1.9 7 5.5" />
    </svg>
  );
}

/**
 * The bottom tabs on phones. Clients get GlowFeed, Explore, Booking and
 * GlowID; professionals get their own tabs with Create.
 */
export function ClientTabs() {
  const { account } = useAccount();
  const path = usePathname();
  if (account?.role === "PROFESSIONAL") return <ProTabs />;
  if (account?.role !== "CLIENT") return null;
  return (
    <>
      <div className={styles.tabsSpacer} aria-hidden="true" />
      <nav className={styles.tabs} aria-label="StyleUp">
        {TABS.map((tab) => {
          const current = path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href === "/glowid" ? ownGlowIdPath(account) : tab.href}
              prefetch
              className={styles.tab}
              aria-current={current ? "page" : undefined}
            >
              <span className={styles.tabIcon}>
                <TabIcon name={tab.icon} />
              </span>
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </>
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
