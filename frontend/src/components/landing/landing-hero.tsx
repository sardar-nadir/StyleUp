"use client";

import type { CSSProperties } from "react";

import { ActionButton } from "@/components/ui/action";

import { WORLDS } from "./content";
import styles from "./landing-hero.module.css";
import { HandleField } from "./landing-previews";

/** Dot centres of the six-dot arc in the StyleUp mark, as fractions. */
const ARC = [
  [0, 1],
  [0.184, 0.339],
  [0.392, 0],
  [0.608, 0],
  [0.816, 0.339],
  [1, 1],
] as const;

/** The opening: the six-dot mark, the promise and the GlowID claim. */
export function LandingHero({
  handle,
  onHandle,
  onRequestGlowId,
}: {
  handle: string;
  onHandle: (value: string) => void;
  onRequestGlowId: () => void;
}) {
  return (
    <section
      className={`world-blend ${styles.hero}`}
      aria-labelledby="hero-heading"
      data-dark
    >
      <div className={styles.mark} aria-hidden="true">
        {WORLDS.map(({ slug }, index) => (
          <span
            key={slug}
            data-world={slug}
            style={
              {
                "--i": index,
                left: `${ARC[index][0] * 100}%`,
                top: `${ARC[index][1] * 100}%`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <h1 id="hero-heading">
        Your Beauty World, <span>connected.</span>
      </h1>
      <p className={styles.description}>
        Discover, create, connect and book across six Beauty Worlds.
      </p>
      <form
        className={styles.request}
        onSubmit={(event) => {
          event.preventDefault();
          onRequestGlowId();
        }}
      >
        <HandleField
          id="hero-handle"
          handle={handle}
          onHandle={onHandle}
          compact
        />
        <ActionButton type="submit" className={styles.primaryAction}>
          Request Your GlowID
        </ActionButton>
      </form>
    </section>
  );
}
