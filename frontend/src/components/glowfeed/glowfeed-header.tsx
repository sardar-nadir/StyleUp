"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { request, type Account } from "@/lib/styleup-api";

import { signedImageUrl } from "./feed-api";
import styles from "./glowfeed.module.css";

const LINKS = {
  CLIENT: [
    { href: "/glowfeed", label: "GlowFeed" },
    { href: "/bookings", label: "Bookings" },
  ],
  PROFESSIONAL: [
    { href: "/glowfeed", label: "GlowFeed" },
    { href: "/studio/appointments", label: "Appointments" },
    { href: "/studio/looks/new", label: "Add a Look" },
  ],
  ADMIN: [{ href: "/glowfeed", label: "GlowFeed" }],
} as const;

/** The last photo shown, so it doesn't blink on every screen change. */
let lastPhoto: { glowId: string; url: string | null } | undefined;

/** The signed-in person's own photo: undefined while loading, null if none. */
function useOwnPhoto(account: Account | null | undefined) {
  const role = account?.role;
  const glowId = account?.glowId;
  const [url, setUrl] = useState<string | null | undefined>(() =>
    glowId && lastPhoto?.glowId === glowId ? lastPhoto.url : undefined,
  );

  useEffect(() => {
    if (!role) return;
    const controller = new AbortController();
    const load = async () => {
      if (role === "ADMIN") return null;
      const { data } = await request<{
        data: { avatar?: { accessUrl: string } | null };
      }>(
        role === "CLIENT" ? "/api/v1/clients/me" : "/api/v1/professionals/me",
        { signal: controller.signal },
      );
      if (!data.avatar) return null;
      return (await signedImageUrl(data.avatar.accessUrl))?.url ?? null;
    };
    // The photo is an extra: without it the link shows the person's initial.
    load()
      .catch(() => null)
      .then((value) => {
        if (controller.signal.aborted) return;
        if (glowId) lastPhoto = { glowId, url: value };
        setUrl(value);
      });
    return () => controller.abort();
  }, [glowId, role]);

  return [url, () => setUrl(null)] as const;
}

/** App header for GlowFeed, Looks and bookings: places to go, then you. */
export function GlowFeedHeader() {
  const { account } = useAccount();
  const [photo, dropPhoto] = useOwnPhoto(account);
  const path = usePathname();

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
          <>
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
            </nav>
            <Link
              href="/glowid"
              className={styles.me}
              aria-label={`Your GlowID${account.glowId ? `, @${account.glowId}` : ""}`}
            >
              {account.glowId && (
                <span className={styles.meHandle}>@{account.glowId}</span>
              )}
              <span className={styles.meAvatar} aria-hidden="true">
                {photo ? (
                  <Image
                    src={photo}
                    alt=""
                    fill
                    sizes="40px"
                    unoptimized
                    onError={dropPhoto}
                  />
                ) : (
                  photo === null &&
                  (account.name.trim().charAt(0).toUpperCase() || "@")
                )}
              </span>
            </Link>
          </>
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
