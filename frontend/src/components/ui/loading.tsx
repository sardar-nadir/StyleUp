"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { WORLD_ARC, WORLDS } from "@/components/landing/content";

import styles from "./loading.module.css";

const useBrowserLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** How long a load runs before the screen says why it might be slow. */
const SLOW_MS = 6_000;

/**
 * The one loading state: the six-dot arc of the StyleUp mark, each World's dot
 * lifting in turn. `screen` fills the page; otherwise it sits in its section.
 */
export function Loading({
  label,
  screen = false,
}: {
  label: string;
  screen?: boolean;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  const [slow, setSlow] = useState(false);

  // Every loader shares one clock, so when one loading step hands over to the
  // next the dots carry on instead of starting again.
  useBrowserLayoutEffect(() => {
    for (const animation of mark.current?.getAnimations?.({ subtree: true }) ??
      [])
      animation.startTime = 0;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={styles.loading} data-screen={screen || undefined}>
      <span ref={mark} className={styles.mark} aria-hidden="true">
        {WORLDS.map(({ slug }, index) => (
          <span
            key={slug}
            data-world={slug}
            style={
              {
                "--i": index,
                left: `${WORLD_ARC[index]![0] * 100}%`,
                top: `${WORLD_ARC[index]![1] * 100}%`,
              } as CSSProperties
            }
          />
        ))}
      </span>
      <div role="status" className={styles.words}>
        <p className={styles.label}>{label}</p>
        {slow && (
          <p className={styles.slow}>
            Still working. After a quiet spell, StyleUp can take up to a minute
            to wake up.
          </p>
        )}
      </div>
    </div>
  );
}
