import type { Metadata } from "next";

import { LandingHeader } from "@/components/landing/landing-header";
import { WORLD_ARC, WORLDS } from "@/components/landing/content";
import page from "@/components/landing/landing-page.module.css";
import { ActionLink } from "@/components/ui/action";

import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "Page not found | StyleUp" };

/** Any address that doesn't exist: the mark with one dot missing, and ways on. */
export default function NotFound() {
  return (
    <div className={page.landing}>
      <a className={page.skipLink} href="#main-content">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content" className={styles.lost}>
        <div className={styles.mark} aria-hidden="true">
          {WORLDS.map(({ slug }, index) => (
            <span
              key={slug}
              data-world={slug}
              style={{
                left: `${WORLD_ARC[index][0] * 100}%`,
                top: `${WORLD_ARC[index][1] * 100}%`,
              }}
            />
          ))}
        </div>
        <h1>This page isn’t here.</h1>
        <p>
          Error 404. The link may be mistyped, or the page may have moved or
          been removed.
        </p>
        <div className={styles.actions}>
          <ActionLink href="/" className={styles.primary}>
            Go to homepage
          </ActionLink>
          <ActionLink
            href="/glowfeed"
            variant="outline"
            className={styles.secondary}
          >
            Open GlowFeed
          </ActionLink>
        </div>
      </main>
    </div>
  );
}
