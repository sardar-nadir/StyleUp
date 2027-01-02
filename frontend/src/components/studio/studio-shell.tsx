"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Loading } from "@/components/ui/loading";
import { useAccount } from "@/components/auth/auth-controls";
import { StepBar } from "@/components/ui/step-bar";
import { signedImageUrl } from "@/components/glowfeed/feed-api";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import {
  accountDestination,
  type Account,
  type AccountType,
} from "@/lib/styleup-api";

import type { RequirementKey } from "./studio-api";
import styles from "./studio.module.css";

/** The setup journey after a professional signs up, in order. The menu comes
    before Looks, so a Look can link to a service as it is added. */
export const SETUP = [
  { key: "worlds", href: "/onboarding", label: "Beauty Worlds" },
  { key: "details", href: "/studio/details?setup=1", label: "Studio details" },
  { key: "services", href: "/studio/services?setup=1", label: "Your menu" },
  { key: "looks", href: "/studio/looks?setup=1", label: "Your Looks" },
  { key: "hours", href: "/studio/hours?setup=1", label: "Your week" },
  { key: "share", href: "/studio/share?setup=1", label: "Share your page" },
] as const;
export type SetupKey = (typeof SETUP)[number]["key"];

export function nextSetup(key: SetupKey) {
  const at = SETUP.findIndex((step) => step.key === key);
  return SETUP[at + 1]?.href ?? "/glowid";
}

/** What booking still needs, in words, and where to do it. */
export const REQUIREMENTS: Record<
  RequirementKey,
  { label: string; href: string }
> = {
  account_active: { label: "Your account is active", href: "/glowid" },
  email_verified: { label: "Verify your email", href: "/verify-email" },
  booking_world: { label: "Join the Hair World", href: "/onboarding" },
  active_location: {
    label: "Add where you work",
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
 * Shows a studio screen (or, with `role`, a client's account screen) to its
 * owner only. Guests sign in first; other roles are told who it is for. The
 * backend checks ownership on every request; this only routes people.
 */
export function StudioGate({
  role = "PROFESSIONAL",
  children,
}: {
  role?: AccountType;
  children: (account: Account) => ReactNode;
}) {
  const router = useRouter();
  const { account, error, retry } = useAccount();
  const destination = accountDestination(account ?? null);
  const allowed = account?.role === role && destination === "/glowid";

  useEffect(() => {
    if (account === undefined || allowed) return;
    if (account && account.role !== role) return;
    router.replace(
      destination === "/login"
        ? `/login?role=${role.toLowerCase()}&continue=account`
        : destination,
    );
  }, [account, allowed, destination, role, router]);

  if (account && allowed) return children(account);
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
  if (account && account.role !== role)
    return (
      <MemberPage className={styles.canvas}>
        <main className={styles.screen}>
          <div className={styles.screenInner}>
            <h1 className={styles.title}>
              {role === "CLIENT" ? "For clients" : "For professionals"}
            </h1>
            <p className={styles.lede}>
              {role === "CLIENT"
                ? "These settings are part of a client account."
                : "Studio tools are part of a professional account."}
            </p>
            <p className={styles.note}>
              <Link href="/glowid" className={styles.outline}>
                Open your GlowID
              </Link>
            </p>
          </div>
        </main>
      </MemberPage>
    );
  return (
    <main aria-busy="true">
      <Loading
        screen
        label={
          role === "CLIENT" ? "Opening your account…" : "Opening your studio…"
        }
      />
    </main>
  );
}

/** Set while a screen is open in a panel over the GlowID page. */
export const PanelContext = createContext<{
  close: (saved?: boolean) => void;
  setDirty: (dirty: boolean) => void;
} | null>(null);

/** Leaves an editor after saving: closes its panel, or opens `href`. */
export function useExit() {
  const panel = useContext(PanelContext);
  const router = useRouter();
  return (href: string) => (panel ? panel.close(true) : router.push(href));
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

type HistoryEntry = { index: number; url: string | null };

/**
 * True when the browser's Back leads to another StyleUp screen. Signing in and
 * setup don't count, since they only send members on again. Browsers without
 * the Navigation API use the screen's own back link.
 */
function cameFromScreen() {
  const { navigation } = window as Window & {
    navigation?: {
      currentEntry: HistoryEntry | null;
      entries(): HistoryEntry[];
    };
  };
  const url =
    navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url;
  return (
    !!url &&
    !/^\/(login|signup|onboarding|verify-email|email-verified|forgot-password|reset-password)$/.test(
      new URL(url).pathname,
    )
  );
}

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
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
 * right and, in setup, the step count with "Set up later". With `backToOrigin`
 * the arrow returns to the screen they came from, and `back` is the fallback.
 * `wide` lines the screen up with the navbar. `titleActions` sit beside the
 * title on desktop only, so the screen also shows them itself on phones.
 */
export function StudioScreen({
  title,
  back = "/glowid",
  backLabel = "Back to your GlowID",
  backToOrigin = false,
  action,
  titleActions,
  wide = false,
  setup,
  dirty = false,
  lede,
  children,
}: {
  title: string;
  back?: string;
  backLabel?: string;
  backToOrigin?: boolean;
  action?: ReactNode;
  titleActions?: ReactNode;
  wide?: boolean;
  setup?: SetupKey;
  dirty?: boolean;
  lede?: ReactNode;
  children: ReactNode;
}) {
  const panel = useContext(PanelContext);
  const leave = useUnsaved(dirty);
  const heading = useRef<HTMLHeadingElement>(null);
  const path = usePathname();
  const router = useRouter();
  const step = setup ? SETUP.findIndex((item) => item.key === setup) : -1;

  // A new screen starts reading at its title.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [path]);

  useEffect(() => panel?.setDirty(dirty), [dirty, panel]);

  function goBack(event: MouseEvent) {
    leave(event);
    if (
      !backToOrigin ||
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !cameFromScreen()
    )
      return;
    event.preventDefault();
    router.back();
  }

  if (panel)
    return (
      <div className={styles.panelScreen}>
        <div className={styles.panelTop}>
          <h2 className={styles.title} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className={styles.close}
            aria-label="Close"
            onClick={() => panel.close()}
          >
            <CloseIcon />
          </button>
        </div>
        {lede && <p className={styles.lede}>{lede}</p>}
        {action}
        {children}
      </div>
    );

  return (
    <MemberPage className={styles.canvas} onLeave={leave}>
      <main className={styles.screen} data-wide={wide || undefined}>
        <div className={styles.screenInner}>
          {step >= 0 && (
            <div className={styles.setup}>
              <div className={styles.setupLine}>
                <span>
                  Step {step + 1} of {SETUP.length}
                </span>
                <Link href="/glowid" className={styles.later} onClick={leave}>
                  Set up later
                </Link>
              </div>
              <StepBar current={step + 1} total={SETUP.length} />
            </div>
          )}
          <div className={styles.screenTop}>
            <Link
              href={step > 0 ? SETUP[step - 1]!.href : back}
              className={styles.back}
              aria-label={
                step > 0 ? `Back to ${SETUP[step - 1]!.label}` : backLabel
              }
              onClick={goBack}
            >
              <BackIcon />
              Back
            </Link>
            {action}
          </div>
          <div className={styles.titleRow}>
            <h1 className={styles.title} ref={heading} tabIndex={-1}>
              {title}
            </h1>
            {titleActions && (
              <div className={styles.titleActions}>{titleActions}</div>
            )}
          </div>
          {lede && <p className={styles.lede}>{lede}</p>}
          {children}
        </div>
      </main>
    </MemberPage>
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
