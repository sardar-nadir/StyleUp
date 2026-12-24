"use client";

import Image from "next/image";
import Link from "next/link";

import { useAccount } from "@/components/auth/auth-controls";

import styles from "./glowfeed.module.css";

/** App header for GlowFeed and Looks: the wordmark and the visitor's GlowID. */
export function GlowFeedHeader() {
  const { account } = useAccount();
  const initial = account?.name.trim().charAt(0).toUpperCase() || "@";

  return (
    <header className={styles.header}>
      <div className={styles.headerBar}>
        <Link href="/glowfeed" className={styles.logo} aria-label="GlowFeed">
          <Image
            src="/styleup/styleup-logo-light.svg"
            alt=""
            width={108}
            height={36}
            priority
          />
        </Link>
        {account ? (
          <div className={styles.signedIn}>
            {account.role === "CLIENT" && (
              <Link href="/bookings" className={styles.headerLink}>
                Bookings
              </Link>
            )}
            {account.role === "PROFESSIONAL" && (
              <Link href="/account" className={styles.headerLink}>
                Your studio
              </Link>
            )}
            <Link
              href="/account"
              className={styles.me}
              aria-label={`Your GlowID${account.glowId ? `, @${account.glowId}` : ""}`}
            >
              {account.glowId && (
                <span className={styles.meHandle}>@{account.glowId}</span>
              )}
              <span className={styles.meAvatar} aria-hidden="true">
                {initial}
              </span>
            </Link>
          </div>
        ) : account === null ? (
          <nav className={styles.guest} aria-label="Account">
            <Link href="/login">Sign in</Link>
            <Link href="/signup" className={styles.join}>
              Join StyleUp
            </Link>
          </nav>
        ) : (
          <span className={styles.mePending} aria-hidden="true" />
        )}
      </div>
    </header>
  );
}
