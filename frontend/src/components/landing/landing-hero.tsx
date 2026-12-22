"use client";

import { useEffect, useState, type KeyboardEvent } from "react";

import { ActionButton } from "@/components/ui/action";

import { LANDING_MEDIA, WORLDS, type World } from "./content";
import styles from "./landing-hero.module.css";
import { HandleField } from "./landing-previews";
import { Portrait } from "./portrait";

const ROTATION_DELAY = 5_000;
const WORLD_SYMBOLS: Record<World["slug"], string> = {
  hair: "M8 9l12 10M8 15 20 5M8 9a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Zm0 11a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z",
  nails: "M10 9V3h4v6m-5 0h6a1 1 0 0 1 1 1v10H8V10a1 1 0 0 1 1-1Z",
  makeup: "M10 8V5l4-2v5m-5 4V8h6v4m-7 0h8v8H8z",
  skin: "M12 3c3 4 6 8 6 11a6 6 0 1 1-12 0c0-3 3-7 6-11Z",
  eyes: "M2 12s4-5.5 10-5.5S22 12 22 12s-4 5.5-10 5.5S2 12 2 12Zm12.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  body: "M12 3c.5 5.4 3.6 8.5 9 9-5.4.5-8.5 3.6-9 9-.5-5.4-3.6-8.5-9-9 5.4-.5 8.5-3.6 9-9Z",
};

function nextWorld(event: KeyboardEvent<HTMLDivElement>, current: number) {
  const next = {
    ArrowRight: (current + 1) % WORLDS.length,
    ArrowLeft: (current + WORLDS.length - 1) % WORLDS.length,
    Home: 0,
    End: WORLDS.length - 1,
  }[event.key];

  if (next === undefined) return;
  event.preventDefault();
  event.currentTarget.querySelectorAll("button")[next]?.focus();
  return next;
}

export function LandingHero({
  handle,
  onHandle,
  onWorld,
  onRequestGlowId,
  dialogOpen,
}: {
  handle: string;
  onHandle: (value: string) => void;
  onWorld: (world: World) => void;
  onRequestGlowId: () => void;
  dialogOpen: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const world = WORLDS[selected];

  useEffect(() => {
    const preference = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    );
    const update = () => setMotionAllowed(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!autoplay || !motionAllowed || hovered || focused || dialogOpen) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setSelected((current) => (current + 1) % WORLDS.length);
      }
    }, ROTATION_DELAY);
    return () => window.clearInterval(timer);
  }, [autoplay, dialogOpen, focused, hovered, motionAllowed]);

  function selectWorld(index: number) {
    setAutoplay(false);
    setSelected(index);
  }

  return (
    <section className={styles.hero} aria-labelledby="hero-heading">
      <div className={styles.heroLayout}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>
            Six Beauty Worlds. One connected ecosystem.
          </p>
          <h1 id="hero-heading">
            Your Beauty World, <span>connected.</span>
          </h1>
          <p className={styles.description}>
            Discover your next look, connect with talented beauty professionals
            and build your beauty identity, all in one place.
          </p>
        </div>
        <div
          id="beauty-worlds"
          className={styles.showcase}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setFocused(false);
          }}
        >
          <div className={styles.showcaseHeading}>
            <h2>Find your World.</h2>
            <a href="#world-selectors">Explore Your World</a>
          </div>
          <p>
            From the way you express yourself to the way you care for yourself,
            discover the beauty interests, talent and experiences that make you,
            you.
          </p>
          <article
            className={styles.feature}
            aria-labelledby="featured-world-name"
            data-world={world.slug}
          >
            <Portrait
              key={`${world.slug}-image`}
              src={LANDING_MEDIA.worlds[world.slug]}
              sizes="(min-width: 1200px) 570px, (min-width: 900px) 48vw, 94vw"
              eager
            />
            {motionAllowed && (
              <button
                className={styles.rotation}
                type="button"
                aria-label={
                  autoplay ? "Pause World rotation" : "Resume World rotation"
                }
                onClick={() => setAutoplay((playing) => !playing)}
              >
                <span aria-hidden="true">{autoplay ? "Ⅱ" : "▶"}</span>
              </button>
            )}
            <div
              key={`${world.slug}-copy`}
              className={styles.featureCopy}
              data-dark
            >
              <h3 id="featured-world-name">{world.name}</h3>
              <p>{world.description}</p>
              <ActionButton
                className={styles.gradientAction}
                onClick={() => onWorld(world)}
              >
                Explore {world.name} World <span aria-hidden="true">→</span>
              </ActionButton>
            </div>
          </article>
          <div
            id="world-selectors"
            tabIndex={-1}
            className={styles.selectors}
            role="group"
            aria-label="Choose a featured Beauty World"
            onKeyDown={(event) => {
              const current = [
                ...event.currentTarget.querySelectorAll("button"),
              ].indexOf(event.target as HTMLButtonElement);
              if (current < 0) return;
              const next = nextWorld(event, current);
              if (next !== undefined) selectWorld(next);
            }}
          >
            {WORLDS.map(({ slug, name }, index) => (
              <button
                key={slug}
                type="button"
                className={styles.selector}
                data-world={slug}
                aria-pressed={index === selected}
                onClick={() => selectWorld(index)}
              >
                <span className={styles.thumbnail}>
                  <Portrait src={LANDING_MEDIA.worlds[slug]} sizes="64px" />
                </span>
                {name}
              </button>
            ))}
          </div>
        </div>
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
          <ActionButton type="submit" className={styles.gradientAction}>
            Request Your GlowID <span aria-hidden="true">→</span>
          </ActionButton>
        </form>
      </div>
    </section>
  );
}

export function GlowIDConnection({
  handle,
  onAvailability,
}: {
  handle: string;
  onAvailability: () => void;
}) {
  return (
    <section
      id="glow-id"
      className={styles.oneGlow}
      aria-labelledby="one-glow-heading"
    >
      <div className={styles.glowIntro}>
        <p className={styles.eyebrow}>One GlowID</p>
        <h2 id="one-glow-heading">One identity connects your Worlds.</h2>
        <p className={styles.description}>
          Your interests, your Looks and your next appointment, in one place.
        </p>
      </div>
      <div
        className={styles.orbit}
        role="group"
        aria-label="GlowID connects all six Beauty Worlds"
      >
        <svg
          className={styles.orbitLines}
          viewBox="0 0 320 330"
          fill="none"
          aria-hidden="true"
        >
          <path data-world="hair" d="M160 165V27" />
          <path data-world="nails" d="m160 165 120-70" />
          <path data-world="makeup" d="m160 165 120 70" />
          <path data-world="skin" d="M160 165v137" />
          <path data-world="eyes" d="M160 165 40 235" />
          <path data-world="body" d="M160 165 40 95" />
        </svg>
        {WORLDS.map(({ slug, name }) => (
          <span
            key={slug}
            className={styles.orbitNode}
            data-world={slug}
            role="img"
            aria-label={name}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={WORLD_SYMBOLS[slug]} />
            </svg>
          </span>
        ))}
        <div className={styles.orbitProfile}>
          <div className={styles.orbitAvatar}>
            <Portrait src={LANDING_MEDIA.glowAvatar} sizes="52px" />
          </div>
          <strong>@{handle || "yourhandle"}</strong>
          <span>GlowID</span>
        </div>
      </div>
      <div className={styles.availability}>
        <div className={styles.availabilityPhoto}>
          <Portrait src={LANDING_MEDIA.copperSwing} sizes="54px" />
        </div>
        <div className={styles.availabilityCopy}>
          <strong>Copper Swing</strong>
          <span>Hair World · Example</span>
        </div>
        <button
          type="button"
          className={styles.gradientAction}
          onClick={onAvailability}
        >
          See availability
        </button>
      </div>
    </section>
  );
}
