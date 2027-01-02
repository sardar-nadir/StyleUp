"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { SignOutButton } from "@/components/auth/sign-out";
import { AccountMenu } from "@/components/glowfeed/account-menu";

import { LANDING_MEDIA, SECTION_LINKS } from "./content";
import styles from "./landing-header.module.css";
import { useSignedIn } from "./use-signed-in";

/** Scroll distance that counts as a change of direction, in pixels. */
const DIRECTION_THRESHOLD = 6;
const TOP_ZONE = 24;

/**
 * Clear over the white hero, out of the way while reading down the page, and back
 * as a frosted bar when the visitor scrolls up.
 */
function useHeaderState() {
  const [state, setState] = useState({ hidden: false, solid: false });

  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const set = (hidden: boolean, solid: boolean) =>
      setState((current) =>
        current.hidden === hidden && current.solid === solid
          ? current
          : { hidden, solid },
      );

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (y <= TOP_ZONE) {
        last = y;
        set(false, false);
      } else if (Math.abs(y - last) >= DIRECTION_THRESHOLD) {
        const down = y > last;
        last = y;
        if (down) setState(({ solid }) => ({ hidden: true, solid }));
        else set(false, true);
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    // A reload can restore a position part-way down the page.
    if (last > TOP_ZONE) {
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        set(false, true);
      });
    }
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
    };
  }, []);

  return state;
}

export function LandingHeader() {
  const { signedIn, path, account, failed } = useSignedIn();
  const { hidden, solid } = useHeaderState();
  const onLanding = usePathname() === "/";
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();

  return (
    <>
      <header
        className={styles.header}
        data-hidden={hidden || undefined}
        data-solid={solid || undefined}
      >
        <div className={styles.bar}>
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
              <>
                {/* On desktop their own menu takes this link's place. */}
                <Link
                  href={path}
                  className={styles.join}
                  data-small={!failed || undefined}
                >
                  Your GlowID
                </Link>
                {account && (
                  <div className={styles.account}>
                    <AccountMenu
                      account={account}
                      glowId={{ href: path }}
                      stay
                    />
                  </div>
                )}
              </>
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
              <>
                <Link href={path}>Your GlowID</Link>
                <SignOutButton />
              </>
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
