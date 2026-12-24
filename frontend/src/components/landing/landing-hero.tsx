"use client";

import { Fragment, type CSSProperties } from "react";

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

const HEADLINE = ["Your", "Beauty", "World,", "Connected."];

/** The opening: the six-dot mark, the promise and the GlowID request. */
export function LandingHero({
  handle,
  onHandle,
  onRequestGlowId,
  onProfessional,
}: {
  handle: string;
  onHandle: (value: string) => void;
  onRequestGlowId: () => void;
  onProfessional: () => void;
}) {
  return (
    <section
      className={`world-blend ${styles.hero}`}
      aria-labelledby="hero-heading"
      data-dark
    >
      <div className={styles.content}>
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
          {HEADLINE.map((word, index) => (
            <Fragment key={word}>
              <span style={{ "--i": index } as CSSProperties}>{word}</span>{" "}
            </Fragment>
          ))}
        </h1>
        <p className={styles.description}>
          Discover the looks you love. Connect with the talent behind them. Turn
          inspiration into real experiences.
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
        <button
          type="button"
          className={styles.secondaryAction}
          onClick={onProfessional}
        >
          Join as a Professional
        </button>
      </div>
    </section>
  );
}
