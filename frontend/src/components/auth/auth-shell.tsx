import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import type { AccountType } from "@/lib/styleup-api";

import styles from "./auth.module.css";

export const AUTH_ART = {
  CLIENT: "/styleup/auth/client.webp",
  PROFESSIONAL: "/styleup/auth/professional.webp",
} as const;

export function AuthShell({
  title,
  description,
  children,
  role,
  progress,
  accountPicker = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  role?: AccountType;
  progress?: { current: number; total: number };
  accountPicker?: boolean;
}) {
  return (
    <main className={styles.shell}>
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
      <div
        className={
          accountPicker ? styles.picker : role ? styles.split : styles.centered
        }
      >
        {role && (
          <div className={styles.art} data-role={role}>
            <Image
              src={AUTH_ART[role]}
              alt=""
              fill
              sizes="(min-width: 768px) 48vw, 100vw"
            />
          </div>
        )}
        <div className={styles.panel}>
          {progress && (
            <div className={styles.progress}>
              <span>
                Step {progress.current} of {progress.total}
              </span>
              <progress
                aria-label="Onboarding progress"
                value={progress.current}
                max={progress.total}
              />
            </div>
          )}
          <h1 id="auth-heading" tabIndex={-1}>
            {title}
          </h1>
          {description && <p className={styles.description}>{description}</p>}
          {children}
        </div>
      </div>
    </main>
  );
}
