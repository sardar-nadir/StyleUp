"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { SignOutButton } from "@/components/auth/sign-out";
import { ownGlowIdPath, type Account } from "@/lib/styleup-api";

import styles from "./glowfeed.module.css";

const LINKS = {
  CLIENT: [
    { href: "/glowfeed", label: "GlowFeed" },
    { href: "/explore", label: "Explore" },
    { href: "/bookings", label: "Bookings" },
  ],
  PROFESSIONAL: [
    { href: "/glowfeed", label: "GlowFeed" },
    { href: "/explore", label: "Explore" },
    { href: "/studio/appointments", label: "Appointments" },
    { href: "/studio/looks/new", label: "Add a Look" },
  ],
  ADMIN: [
    { href: "/glowfeed", label: "GlowFeed" },
    { href: "/explore", label: "Explore" },
  ],
} as const;

/** On phones the bottom tabs hold the other links, so only GlowID shows. */
function MainNav({ account }: { account: Account }) {
  const path = usePathname();
  return (
    <nav className={styles.headerNav} aria-label="Main">
      {LINKS[account.role].map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
      <Link href={ownGlowIdPath(account)} prefetch data-own>
        GlowID
      </Link>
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

/** App header for GlowFeed, Looks and bookings: places to go, then sign out. */
export function GlowFeedHeader() {
  const { account } = useAccount();
  const solid = useSyncExternalStore(onScroll, scrolled, atTop);

  return (
    <header className={styles.header} data-solid={solid || undefined}>
      <div className={styles.headerBar}>
        <Link href="/" className={styles.logo} aria-label="StyleUp home">
          <Image
            src="/styleup/styleup-logo-light.svg"
            alt=""
            width={108}
            height={36}
            priority
          />
        </Link>
        {account ? (
          <>
            <MainNav account={account} />
            <SignOutButton role={account.role} className={styles.leave} />
          </>
        ) : (
          account === null && (
            <nav className={styles.guest} aria-label="Account">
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
