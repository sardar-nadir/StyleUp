"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type CSSProperties } from "react";

import { LiquidGlass } from "@/components/ui/liquid-glass";

import { LANDING_MEDIA, SECTION_LINKS } from "./content";
import styles from "./landing-header.module.css";
import { useSignedIn } from "./use-signed-in";

export function LandingHeader() {
  const { signedIn, path } = useSignedIn();
  const onLanding = usePathname() === "/";
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  return (
    <>
      <header className={styles.header}>
        <div className={`glass ${styles.bar}`}>
          <LiquidGlass />
          {/* The logo always leads to the landing page; there it scrolls to the top. */}
          {onLanding ? (
            <a href="#top" className={styles.logo} aria-label="StyleUp home">
              <Image
                src={LANDING_MEDIA.wordmark}
                alt=""
                width={122}
                height={41}
                loading="eager"
              />
            </a>
          ) : (
            <Link href="/" className={styles.logo} aria-label="StyleUp home">
              <Image
                src={LANDING_MEDIA.wordmark}
                alt=""
                width={122}
                height={41}
                loading="eager"
              />
            </Link>
          )}
          <nav className={styles.links} aria-label="Main">
            {SECTION_LINKS.map(({ label, href }) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <div
            className={styles.actions}
            data-pending={signedIn === undefined || undefined}
          >
            {signedIn ? (
              <Link href={path} className={styles.join}>
                Your GlowID
              </Link>
            ) : (
              <>
                <Link href="/login" className={styles.signIn}>
                  Sign in
                </Link>
                <Link href="/signup" className={styles.join}>
                  Join StyleUp
                </Link>
              </>
            )}
            <button
              type="button"
              className={styles.menuButton}
              aria-label="Open menu"
              aria-haspopup="dialog"
              onClick={() => menu.current?.showModal()}
            >
              <span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      <dialog
        ref={menu}
        className={`world-blend ${styles.menu}`}
        aria-label="Menu"
        data-dark
      >
        <div className={styles.menuInner}>
          <div className={styles.menuTop}>
            <Image
              src={LANDING_MEDIA.footerWordmark}
              alt=""
              width={122}
              height={41}
            />
            <button
              type="button"
              className={styles.menuButton}
              data-close
              aria-label="Close menu"
              onClick={close}
            >
              <span aria-hidden="true" />
            </button>
          </div>
          <nav className={styles.menuLinks} aria-label="Menu">
            {SECTION_LINKS.map(({ label, href }, index) => (
              <a
                key={href}
                href={href}
                style={{ "--i": index } as CSSProperties}
                onClick={close}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className={styles.menuActions}>
            {signedIn ? (
              <Link href={path}>Your GlowID</Link>
            ) : (
              <>
                <Link href="/signup">Join StyleUp</Link>
                <Link href="/login" data-variant="glass">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
