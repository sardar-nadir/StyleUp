"use client";

import Link from "next/link";
import { useId, useRef } from "react";

import { useSignOut } from "@/components/auth/sign-out";
import panel from "@/components/ui/header-panel.module.css";
import type { Account } from "@/lib/styleup-api";

import styles from "./account-menu.module.css";

/** The member's name at the end of the desktop header: their GlowID, Sign out. */
export function AccountMenu({
  account,
  glowId,
}: {
  account: Account;
  glowId?: { href: string; current?: "page" | "location" };
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const { leave, pending, error } = useSignOut(account.role);
  const name = account.name.trim() || "Your account";

  return (
    <div className={styles.account}>
      {/* Opening the menu leaves nothing behind; what is inside it can. */}
      <button
        type="button"
        className={styles.trigger}
        popoverTarget={id}
        aria-label={`${name}, account menu`}
        data-stays
        data-current={glowId?.current}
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
          <circle cx="12" cy="12" r="9.5" />
          <circle cx="12" cy="9.8" r="3" />
          <path d="M6.2 19.2c1-2.7 3.2-4 5.8-4s4.8 1.3 5.8 4" />
        </svg>
        <span className={styles.name}>{name}</span>
        <svg
          className={styles.chevron}
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className={`${panel.panel} ${styles.menu}`}
      >
        {glowId && (
          <Link
            href={glowId.href}
            aria-current={glowId.current}
            onClick={() => menu.current?.hidePopover()}
          >
            GlowID
          </Link>
        )}
        <button type="button" disabled={pending} onClick={leave}>
          Sign out
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
