"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { Loading } from "@/components/ui/loading";
import { currentPath, rememberReturn } from "@/lib/return-path";

import { useAccount } from "./auth-controls";
import styles from "./auth.module.css";

/**
 * GlowFeed and Explore are for members. A guest is sent to sign in and comes
 * back to this page afterwards (or after joining). Profiles, Looks and booking
 * open for everyone, because professionals share those links.
 * The pages' data stays behind the API's own rules; this decides what the
 * browser shows.
 */
export function MembersOnly({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { account, error, retry } = useAccount();

  useEffect(() => {
    if (account === null) {
      rememberReturn(currentPath());
      router.replace("/login");
    }
  }, [account, pathname, router]);

  if (account) return children;
  if (error)
    return (
      <main className={styles.gate} role="alert">
        <p>{error}</p>
        <button className={styles.textButton} type="button" onClick={retry}>
          Try again
        </button>
      </main>
    );
  return (
    <main aria-busy="true">
      <Loading screen label="Opening StyleUp…" />
    </main>
  );
}
