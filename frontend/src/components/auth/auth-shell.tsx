import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import type { AccountType } from "@/lib/styleup-api";

import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import { StepBar } from "@/components/ui/step-bar";

import styles from "./auth.module.css";

const AUTH_ART = {
  CLIENT: "/styleup/auth/client.webp",
  PROFESSIONAL: "/styleup/auth/professional.webp",
} as const;

export const CREDENTIAL_ART = {
  CLIENT: "/styleup/auth/client-credentials.webp",
  PROFESSIONAL: "/styleup/auth/professional-credentials.webp",
} as const;

/** Shows `accent`, a word in the title, in the signature gradient. */
function Title({ title, accent }: { title: string; accent?: string }) {
  const at = accent ? title.indexOf(accent) : -1;
  if (!accent || at < 0) return title;
  return (
    <>
      {title.slice(0, at)}
      <span className={styles.accent}>{accent}</span>
      {title.slice(at + accent.length)}
    </>
  );
}

export function AuthShell({
  title,
  accent,
  description,
  children,
  role,
  progress,
  accountPicker = false,
  member = false,
  credentials = false,
  onboarding = false,
}: {
  title: string;
  accent?: string;
  description?: string;
  children: ReactNode;
  role?: AccountType;
  progress?: { current: number; total: number };
  accountPicker?: boolean;
  /** Signed in: the app navbar instead of the public header. */
  member?: boolean;
  credentials?: boolean;
  onboarding?: boolean;
}) {
  const content = (
    <div
      className={
        accountPicker ? styles.picker : role ? styles.split : styles.centered
      }
    >
      {role && (
        <div className={styles.art} data-role={role}>
          <Image
            src={(credentials ? CREDENTIAL_ART : AUTH_ART)[role]}
            alt=""
            fill
            loading={credentials ? "eager" : undefined}
            unoptimized={credentials}
            sizes={
              credentials
                ? undefined
                : "(min-width: 768px) 48vw, (min-width: 556px) 520px, calc(100vw - 36px)"
            }
          />
        </div>
      )}
      <div className={styles.panel}>
        {progress && (
          <div className={styles.progress}>
            <span>
              Step {progress.current} of {progress.total}
            </span>
            <StepBar {...progress} />
          </div>
        )}
        <h1 id="auth-heading" tabIndex={-1}>
          <Title title={title} accent={accent} />
        </h1>
        {description && <p className={styles.description}>{description}</p>}
        {children}
      </div>
    </div>
  );
  if (onboarding)
    return (
      <main className={styles.shell} data-onboarding>
        {content}
      </main>
    );
  if (member)
    return (
      <MemberPage className={styles.shell}>
        <main className={styles.member}>{content}</main>
      </MemberPage>
    );
  return (
    <main className={styles.shell} data-credentials={credentials || undefined}>
      <header className={styles.header}>
        <Link href="/" aria-label="StyleUp home">
          <Image
            src="/styleup/styleup-logo-light.svg"
            alt=""
            width={140}
            height={47}
            priority
          />
        </Link>
        <Link href="/#beauty-worlds">Explore Beauty Worlds</Link>
      </header>
      {content}
    </main>
  );
}
