"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { signedImageUrl } from "@/components/glowfeed/feed-api";
import { accountDestination, type Account } from "@/lib/styleup-api";

import type { RequirementKey } from "./studio-api";
import styles from "./studio.module.css";

/** The setup journey after a professional signs up, in order. */
export const SETUP = [
  { key: "worlds", href: "/onboarding", label: "Beauty Worlds" },
  { key: "details", href: "/studio/details?setup=1", label: "Studio details" },
  { key: "looks", href: "/studio/looks?setup=1", label: "Your Looks" },
  { key: "services", href: "/studio/services?setup=1", label: "Your menu" },
  { key: "hours", href: "/studio/hours?setup=1", label: "Your week" },
  { key: "share", href: "/studio/share?setup=1", label: "Share your page" },
] as const;
export type SetupKey = (typeof SETUP)[number]["key"];

export function nextSetup(key: SetupKey) {
  const at = SETUP.findIndex((step) => step.key === key);
  return SETUP[at + 1]?.href ?? "/account";
}

/** What booking still needs, in words, and where to do it. */
export const REQUIREMENTS: Record<
  RequirementKey,
  { label: string; href: string }
> = {
  account_active: { label: "Your account is active", href: "/account" },
  email_verified: { label: "Verify your email", href: "/verify-email" },
  booking_world: { label: "Join the Hair World", href: "/onboarding" },
  active_location: {
    label: "Add your studio address",
    href: "/studio/details",
  },
  active_service: {
    label: "Add a service to your menu",
    href: "/studio/services",
  },
  working_hours: { label: "Set your working hours", href: "/studio/hours" },
  profile_published: { label: "Publish your page", href: "/studio/public" },
};

/** True when this screen is part of the setup journey (`?setup=1`). */
export function useSetupMode() {
  return useSearchParams().get("setup") === "1";
}

/**
 * Shows a studio screen to its owner only. Guests sign in first; clients and
 * administrators are told this is for professionals. The backend checks
 * ownership on every request; this only routes people to the right place.
 */
export function StudioGate({
  children,
}: {
  children: (account: Account) => ReactNode;
}) {
  const router = useRouter();
  const { account, error, retry } = useAccount();
  const destination = accountDestination(account ?? null);
  const allowed =
    account?.role === "PROFESSIONAL" && destination === "/account";

  useEffect(() => {
    if (account === undefined || allowed) return;
    if (account && account.role !== "PROFESSIONAL") return;
    router.replace(
      destination === "/login" ? "/login?continue=account" : destination,
    );
  }, [account, allowed, destination, router]);

  if (allowed) return children(account);
  if (error)
    return (
      <main className={styles.screen}>
        <div className={styles.screenInner}>
          <div className={styles.error} role="alert">
            <p>{error}</p>
            <button type="button" className={styles.outline} onClick={retry}>
              Try again
            </button>
          </div>
        </div>
      </main>
    );
  if (account && account.role !== "PROFESSIONAL")
    return (
      <main className={styles.screen}>
        <div className={styles.screenInner}>
          <h1 className={styles.title}>For professionals</h1>
          <p className={styles.lede}>
            Studio tools are part of a professional account.
          </p>
          <p className={styles.note}>
            <Link href="/account" className={styles.outline}>
              Open your GlowID
            </Link>
          </p>
        </div>
      </main>
    );
  return (
    <main className={styles.screen} aria-busy="true">
      <p className={styles.loading} role="status">
        Opening your studio…
      </p>
    </main>
  );
}

/** Warns before leaving a screen with changes that are not saved yet. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (event: MouseEvent) => {
    if (dirty && !window.confirm("Leave without saving your changes?"))
      event.preventDefault();
  };
}

function BackIcon() {
  return (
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
  );
}

/**
 * A studio screen: back arrow, the big title, an optional action at the top
 * right and, in setup, the step count with "Set up later".
 */
export function StudioScreen({
  title,
  back = "/account",
  backLabel = "Back to your studio",
  action,
  setup,
  dirty = false,
  lede,
  children,
}: {
  title: string;
  back?: string;
  backLabel?: string;
  action?: ReactNode;
  setup?: SetupKey;
  dirty?: boolean;
  lede?: ReactNode;
  children: ReactNode;
}) {
  const leave = useUnsaved(dirty);
  const heading = useRef<HTMLHeadingElement>(null);
  const path = usePathname();
  const step = setup ? SETUP.findIndex((item) => item.key === setup) : -1;

  // A new screen starts reading at its title.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [path]);

  return (
    <main className={styles.screen}>
      <div className={styles.screenInner}>
        {step >= 0 && (
          <div className={styles.setup}>
            <div className={styles.setupLine}>
              <span>
                Step {step + 1} of {SETUP.length}
              </span>
              <Link href="/account" className={styles.later} onClick={leave}>
                Set up later
              </Link>
            </div>
            <div className={styles.setupBar} aria-hidden="true">
              <span
                style={{ width: `${((step + 1) / SETUP.length) * 100}%` }}
              />
            </div>
          </div>
        )}
        <div className={styles.screenTop}>
          <Link
            href={step > 0 ? SETUP[step - 1]!.href : back}
            className={styles.back}
            aria-label={
              step > 0 ? `Back to ${SETUP[step - 1]!.label}` : backLabel
            }
            onClick={leave}
          >
            <BackIcon />
          </Link>
          {action}
        </div>
        <h1 className={styles.title} ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {lede && <p className={styles.lede}>{lede}</p>}
        {children}
      </div>
    </main>
  );
}

/** A signed photo from private storage, or the professional's initials. */
export function StudioPhoto({
  accessUrl,
  name,
  sizes,
  className,
}: {
  accessUrl?: string | null;
  name: string;
  sizes: string;
  className: string;
}) {
  const [url, setUrl] = useState<{ for: string; url: string | null }>();

  useEffect(() => {
    if (!accessUrl) return;
    let live = true;
    signedImageUrl(accessUrl).then(
      (value) => live && setUrl({ for: accessUrl, url: value?.url ?? null }),
      () => live && setUrl({ for: accessUrl, url: null }),
    );
    return () => {
      live = false;
    };
  }, [accessUrl]);

  const shown = accessUrl && url?.for === accessUrl ? url.url : null;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
  return (
    <div className={className}>
      {shown ? (
        <Image
          src={shown}
          alt={`${name}’s photo`}
          fill
          sizes={sizes}
          unoptimized
        />
      ) : (
        <span className={styles.initials} aria-hidden="true">
          {initials}
        </span>
      )}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  id,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <small id={`${id}-error`} className={styles.fieldError}>
          {error}
        </small>
      ) : (
        hint && (
          <small id={`${id}-hint`} className={styles.fieldHint}>
            {hint}
          </small>
        )
      )}
    </div>
  );
}

/** aria props tying an input to its message. */
export function described(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

export function ErrorNote({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div className={styles.error} role="alert">
      <p>{message}</p>
      {retry && (
        <button type="button" className={styles.outline} onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Arrow() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
