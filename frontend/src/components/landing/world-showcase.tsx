"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { EXPLORE_HAIR, WORLDS, WORLD_STORIES, type World } from "./content";
import styles from "./world-showcase.module.css";
import { Portrait } from "./portrait";

/** Six Worlds as one colour field that changes World as the page scrolls. */
export function SixWorlds({ onWorld }: { onWorld: (world: World) => void }) {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const world = WORLDS[active];
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const box = element.getBoundingClientRect();
      const travel = box.height - window.innerHeight;
      // Load every World's photos before the wipes reveal them.
      if (box.top < window.innerHeight * 2) setNear(true);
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

  /** Where a World sits relative to the one on show. */
  const position = (index: number) =>
    index === active ? "active" : index < active ? "past" : "next";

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
          <h2 id="six-worlds-heading">
            Six Beauty Worlds. One connected ecosystem.
          </h2>
          <div className={styles.worldsCopy} aria-hidden="true">
            {WORLDS.map(({ slug, name }, index) => (
              <div
                key={slug}
                className={styles.copy}
                data-world={slug}
                data-state={position(index)}
              >
                <p className={styles.worldName}>{name}</p>
                <p className={styles.worldLine}>{WORLD_STORIES[slug].line}</p>
              </div>
            ))}
          </div>
          <div className={styles.collage} aria-hidden="true">
            <div className={styles.collageCover}>
              {WORLDS.map(({ slug }, index) => (
                <div
                  key={slug}
                  className={styles.slide}
                  data-state={position(index)}
                >
                  <Portrait
                    src={WORLD_STORIES[slug].cover}
                    sizes="(min-width: 900px) 360px, 64vw"
                    preload={near}
                  />
                </div>
              ))}
            </div>
            <div className={styles.collageDetail}>
              {WORLDS.map(({ slug }, index) => (
                <div
                  key={slug}
                  className={styles.slide}
                  data-state={position(index)}
                >
                  <Portrait
                    src={WORLD_STORIES[slug].detail}
                    sizes="(min-width: 900px) 200px, 38vw"
                    preload={near}
                  />
                </div>
              ))}
            </div>
            {WORLDS.map(({ slug }, index) =>
              WORLD_STORIES[slug].topics.map((text, slot) => (
                <span
                  key={`${slug}-${text}`}
                  className={styles.activity}
                  data-world={slug}
                  data-slot={slot}
                  data-state={position(index)}
                >
                  <span />
                  {text}
                </span>
              )),
            )}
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
            {world.slug === "hair" ? (
              <Link href={EXPLORE_HAIR} className={styles.worldAction}>
                Explore Hair
              </Link>
            ) : (
              <button
                type="button"
                className={styles.worldAction}
                aria-haspopup="dialog"
                aria-label={`Join waitlist for ${world.name}`}
                onClick={() => onWorld(world)}
              >
                Join waitlist
              </button>
            )}
          </div>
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
