"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { SignOutButton } from "@/components/auth/sign-out";
import { currentPath, rememberReturn, returned } from "@/lib/return-path";
import { ownGlowIdPath, type Account } from "@/lib/styleup-api";

import styles from "./glowfeed.module.css";

const destinations = {
  feed: { href: "/glowfeed", label: "GlowFeed" },
  explore: { href: "/explore", label: "Explore" },
  bookings: { href: "/bookings", label: "Bookings", shortLabel: "Booking" },
  appointments: {
    href: "/studio/appointments",
    label: "Appointments",
    shortLabel: "Booking",
  },
  create: { href: "/studio/looks/new", label: "Create" },
  glowid: { href: "/glowid", label: "GlowID" },
} as const;

type Destination = keyof typeof destinations;

const memberDestinations = {
  CLIENT: ["feed", "explore", "bookings", "glowid"],
  PROFESSIONAL: ["feed", "explore", "create", "appointments", "glowid"],
  ADMIN: ["feed", "explore", "glowid"],
} as const satisfies Record<Account["role"], readonly Destination[]>;

function activeDestination(path: string, id: Destination, href: string) {
  if (
    path.toLowerCase() === href.toLowerCase() ||
    (id === "glowid" && path === "/glowid")
  )
    return "page" as const;

  const related =
    (id !== "glowid" && path.startsWith(`${href}/`)) ||
    (id === "feed" && path.startsWith("/looks/")) ||
    (id === "explore" && path.startsWith("/p/")) ||
    (id === "bookings" && path.startsWith("/book/")) ||
    (id === "glowid" &&
      path.startsWith("/studio/") &&
      !path.startsWith("/studio/appointments") &&
      path !== "/studio/looks/new");
  return related ? ("location" as const) : undefined;
}

function memberLinks(account: Account, path: string) {
  return memberDestinations[account.role].map((id) => {
    const destination = destinations[id];
    const href = id === "glowid" ? ownGlowIdPath(account) : destination.href;
    return {
      id,
      href,
      label: destination.label,
      shortLabel:
        "shortLabel" in destination
          ? destination.shortLabel
          : destination.label,
      current: activeDestination(path, id, href),
    };
  });
}

type MemberLinks = ReturnType<typeof memberLinks>;

const bookingIcon = (
  <path d="M8 3v4m8-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3.5 9 2.5 2.5 4.5-5" />
);
const icons: Record<Destination, ReactNode> = {
  feed: (
    <>
      <rect x="5" y="9" width="14" height="11" rx="2" />
      <path d="M7 6h10M9 3h6" />
    </>
  ),
  explore: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  bookings: bookingIcon,
  appointments: bookingIcon,
  create: <path d="M12 5v14M5 12h14" />,
  glowid: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c1.2-3.6 3.9-5.5 7-5.5s5.8 1.9 7 5.5" />
    </>
  ),
};

function MobileNav({ links }: { links: MemberLinks }) {
  return (
    <nav className={styles.mobileNav} aria-label="StyleUp">
      {links.map(({ id, href, shortLabel, current }) => (
        <Link
          key={id}
          href={href}
          className={styles.mobileLink}
          data-create={id === "create" || undefined}
          aria-current={current}
        >
          <span className={styles.mobileIcon}>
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
              {icons[id]}
            </svg>
          </span>
          {shortLabel}
        </Link>
      ))}
    </nav>
  );
}

/** Whether the page has scrolled away from the top, for the frosted header. */
function onScroll(changed: () => void) {
  addEventListener("scroll", changed, { passive: true });
  return () => removeEventListener("scroll", changed);
}
const scrolled = () => scrollY > 4;
const atTop = () => false;

/**
 * The one navbar after signing in: places to go, then sign out. `blend` is for
 * pages on the World blend, where it turns white.
 */
function MemberHeader({
  account,
  blend,
  links,
}: {
  account: Account | null | undefined;
  blend?: boolean;
  links: MemberLinks;
}) {
  const solid = useSyncExternalStore(onScroll, scrolled, atTop);

  return (
    <header
      className={styles.header}
      data-solid={solid || undefined}
      data-blend={blend || undefined}
    >
      <div className={styles.headerBar}>
        <Link href="/" className={styles.logo} aria-label="StyleUp home">
          <Image
            src={
              blend
                ? "/styleup/styleup-footer.svg"
                : "/styleup/styleup-logo-light.svg"
            }
            alt=""
            width={108}
            height={36}
            priority
          />
        </Link>
        {account ? (
          <>
            <nav className={styles.headerNav} aria-label="Main">
              {links.map(({ id, href, label, current }) => (
                <Link key={id} href={href} aria-current={current}>
                  {label}
                </Link>
              ))}
            </nav>
            <div className={styles.headerActions}>
              {account.role !== "ADMIN" && account.emailVerified && (
                <Link
                  href="/notifications"
                  className={styles.notificationLink}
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
                </Link>
              )}
              <SignOutButton role={account.role} />
            </div>
          </>
        ) : (
          account === null && (
            // They come back to the shared page they were looking at.
            <nav
              className={styles.guest}
              aria-label="Account"
              onClick={() => rememberReturn(currentPath())}
            >
              <Link href="/login">Sign in</Link>
              <Link href="/signup" className={styles.join}>
                Join StyleUp
              </Link>
            </nav>
          )
        )}
      </div>
    </header>
  );
}

/**
 * A member screen with the same header and mobile navigation on every page.
 * `onLeave` keeps unsaved edits guarded in both places. `guestHeader` is for
 * pages that open without signing in, where visitors get the ways to join.
 */
export function MemberPage({
  className = "",
  blend,
  guestHeader = false,
  onLeave,
  children,
}: {
  className?: string;
  blend?: boolean;
  guestHeader?: boolean;
  onLeave?: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  const { account } = useAccount();
  const path = usePathname();
  const links = account ? memberLinks(account, path) : [];
  useEffect(() => {
    if (account) returned();
  }, [account, path]);
  const guard =
    onLeave &&
    ((event: MouseEvent) => {
      if (
        !(event.target instanceof Element) ||
        !event.target.closest("a, button")
      )
        return;
      onLeave(event);
      // Sign out is a button, so stopping its default isn't enough.
      if (event.defaultPrevented) event.stopPropagation();
    });
  return (
    <div
      className={`${account || guestHeader ? styles.member : ""} ${className}`}
      data-member-tabs={account?.role}
    >
      {(account || guestHeader) && (
        <div className={styles.guard} onClickCapture={guard}>
          <MemberHeader account={account} blend={blend} links={links} />
        </div>
      )}
      {children}
      {account && (
        <div className={styles.guard} onClickCapture={guard}>
          <MobileNav links={links} />
        </div>
      )}
    </div>
  );
}
