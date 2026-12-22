"use client";

import { useEffect, useRef, useState } from "react";

import { WORLDS, WORLD_STORIES, type World } from "./content";
import styles from "./world-showcase.module.css";
import { Portrait } from "./portrait";

/** Six Worlds as one colour field that changes World as the page scrolls. */
export function SixWorlds({ onWorld }: { onWorld: (world: World) => void }) {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const world = WORLDS[active];
  const story = WORLD_STORIES[world.slug];

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const travel = box.height - window.innerHeight;
      const progress =
        travel > 0 ? Math.min(1, Math.max(0, -box.top / travel)) : 0;
      setActive(
        Math.min(WORLDS.length - 1, Math.floor(progress * WORLDS.length)),
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  function show(index: number) {
    const element = section.current;
    if (!element) return;
    const travel = element.offsetHeight - window.innerHeight;
    const top = element.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((index + 0.5) / WORLDS.length) * travel });
  }

  return (
    <section
      ref={section}
      id="beauty-worlds"
      className={styles.worlds}
      aria-labelledby="six-worlds-heading"
    >
      <div className={styles.worldsStage}>
        <div className={styles.worldsPanel} data-world={world.slug}>
          <h2 id="six-worlds-heading">Six Worlds, one community.</h2>
          <div
            key={world.slug}
            className={styles.worldsCopy}
            aria-hidden="true"
          >
            <p className={styles.worldName}>{world.name}</p>
            <p className={styles.worldLine}>{story.line}</p>
          </div>
          <div className={styles.collage} aria-hidden="true">
            <div className={styles.collageCover}>
              {WORLDS.map(({ slug }) => (
                <div
                  key={slug}
                  className={styles.slide}
                  data-active={slug === world.slug || undefined}
                >
                  <Portrait
                    src={WORLD_STORIES[slug].cover}
                    sizes="(min-width: 900px) 360px, 64vw"
                  />
                </div>
              ))}
            </div>
            <div className={styles.collageDetail}>
              {WORLDS.map(({ slug }) => (
                <div
                  key={slug}
                  className={styles.slide}
                  data-active={slug === world.slug || undefined}
                >
                  <Portrait
                    src={WORLD_STORIES[slug].detail}
                    sizes="(min-width: 900px) 200px, 38vw"
                  />
                </div>
              ))}
            </div>
            {story.activity.map((text, index) => (
              <span
                key={`${world.slug}-${text}`}
                className={styles.activity}
                data-slot={index}
              >
                <span />
                {text}
              </span>
            ))}
          </div>
          <div className={styles.worldsNav}>
            <div
              className={styles.worldDots}
              role="group"
              aria-label="Beauty Worlds"
            >
              {WORLDS.map(({ slug, name }, index) => (
                <button
                  key={slug}
                  type="button"
                  aria-label={name}
                  aria-current={index === active || undefined}
                  onClick={() => show(index)}
                />
              ))}
            </div>
            <button
              type="button"
              className={styles.worldAction}
              aria-haspopup="dialog"
              aria-label={
                world.slug === "hair"
                  ? undefined
                  : `Join waitlist for ${world.name}`
              }
              onClick={() => onWorld(world)}
            >
              {world.slug === "hair" ? "Explore Hair" : "Join waitlist"}
            </button>
          </div>
          <p className={styles.example}>Example activity</p>
        </div>
      </div>
      <ul className="sr-only">
        {WORLDS.map(({ slug, name }) => (
          <li key={slug}>
            {name}: {WORLD_STORIES[slug].line}
          </li>
        ))}
      </ul>
    </section>
  );
}
