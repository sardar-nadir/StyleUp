"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useSignOut } from "@/components/auth/sign-out";
import panel from "@/components/ui/header-panel.module.css";
import { onOwnPhoto, ownPhoto } from "@/lib/own-photo";
import { request, type Account } from "@/lib/styleup-api";

import styles from "./account-menu.module.css";
import { signedImageUrl } from "./feed-api";

const PROFILE = {
  CLIENT: "/api/v1/clients/me",
  PROFESSIONAL: "/api/v1/professionals/me",
  ADMIN: undefined,
} as const;

/** The last photo shown, so it is there at once on the next screen. */
let last: { accessUrl: string; url: string } | undefined;

/** The member's own photo in a ring, or their initials. */
function Avatar({ account, name }: { account: Account; name: string }) {
  const own = useSyncExternalStore(onOwnPhoto, ownPhoto, () => undefined);
  // Null when they have no photo, undefined until that is known.
  const accessUrl =
    own && own.glowId === account.glowId ? own.accessUrl : undefined;
  const [signed, setSigned] = useState(last);

  // Asked for once, and only where the menu shows; `request` notes the answer.
  const path = PROFILE[account.role];
  const unknown = accessUrl === undefined;
  useEffect(() => {
    if (!path || !unknown || !matchMedia("(min-width: 960px)").matches) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal }).catch(() => {
      // Their initials stay; the next screen asks again.
    });
    return () => controller.abort();
  }, [path, unknown]);

  useEffect(() => {
    if (!accessUrl) return;
    let live = true;
    signedImageUrl(accessUrl).then(
      (value) => {
        if (!live || !value) return;
        last = { accessUrl, url: value.url };
        setSigned(last);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [accessUrl]);

  const url = accessUrl && signed?.accessUrl === accessUrl ? signed.url : null;
  return (
    <span className={styles.avatar} aria-hidden="true">
      {url ? (
        <Image
          src={url}
          alt=""
          fill
          sizes="40px"
          unoptimized
          onError={() => setSigned(undefined)}
        />
      ) : (
        name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join("")
      )}
    </span>
  );
}

function MenuIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** The member's name at the end of the desktop header: their GlowID, Sign out. */
export function AccountMenu({
  account,
  glowId,
  stay = false,
}: {
  account: Account;
  glowId?: { href: string; current?: "page" | "location" };
  /** On public pages, signing out keeps the page open. */
  stay?: boolean;
}) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const { leave, pending, error } = useSignOut(stay ? undefined : account.role);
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
        <Avatar account={account} name={name} />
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
            <MenuIcon>
              <circle cx="12" cy="8" r="4" />
              <path d="M5 21v-1.5a4.5 4.5 0 0 1 4.5-4.5h5a4.5 4.5 0 0 1 4.5 4.5V21" />
            </MenuIcon>
            GlowID
          </Link>
        )}
        <button type="button" disabled={pending} onClick={leave}>
          <MenuIcon>
            <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15.5 8l4 4-4 4M19.5 12H9.5" />
          </MenuIcon>
          Sign out
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
