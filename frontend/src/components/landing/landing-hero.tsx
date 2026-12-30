"use client";

import { Fragment, type CSSProperties } from "react";

import type { GlowIdEntry } from "@/components/auth/use-glow-id";
import { ActionButton, ActionLink } from "@/components/ui/action";

import { WORLD_ARC, WORLDS } from "./content";
import styles from "./landing-hero.module.css";
import { HandleField } from "./landing-previews";
import { useSignedIn } from "./use-signed-in";

const HEADLINE = ["Your", "Beauty", "World,", "Connected."];

/** The opening: the six-dot mark, the promise and the GlowID request, or
    the way back in for someone who already has one. */
export function LandingHero({
  glowId,
  onRequestGlowId,
  onProfessional,
}: {
  glowId: GlowIdEntry;
  onRequestGlowId: (form: HTMLFormElement) => void;
  onProfessional: () => void;
}) {
  const { signedIn, path } = useSignedIn();

  return (
    <section className={styles.hero} aria-labelledby="hero-heading">
      <div className={styles.content}>
        <div className={styles.mark} aria-hidden="true">
          {WORLDS.map(({ slug }, index) => (
            <span
              key={slug}
              data-world={slug}
              style={
                {
                  "--i": index,
                  left: `${WORLD_ARC[index][0] * 100}%`,
                  top: `${WORLD_ARC[index][1] * 100}%`,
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
        {signedIn ? (
          <div className={`${styles.request} ${styles.member}`}>
            <ActionLink href="/glowfeed" className={styles.primaryAction}>
              Open GlowFeed
            </ActionLink>
            <ActionLink
              href={path}
              variant="outline"
              className={styles.memberAction}
            >
              Your GlowID
            </ActionLink>
          </div>
        ) : (
          <>
            <form
              className={styles.request}
              data-pending={signedIn === undefined || undefined}
              onSubmit={(event) => {
                event.preventDefault();
                onRequestGlowId(event.currentTarget);
              }}
            >
              <HandleField id="hero-handle" glowId={glowId} compact />
              <ActionButton
                type="submit"
                variant="signature"
                className={styles.primaryAction}
              >
                Request Your GlowID
              </ActionButton>
            </form>
            <button
              type="button"
              className={styles.secondaryAction}
              data-pending={signedIn === undefined || undefined}
              onClick={onProfessional}
            >
              Join as a Professional
            </button>
          </>
        )}
      </div>
    </section>
  );
}
