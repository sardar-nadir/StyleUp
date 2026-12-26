"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";

import { signupHref } from "@/lib/glow-id";
import type { AccountType } from "@/lib/styleup-api";

import { WORLDS, type World } from "./content";
import { LandingHeader } from "./landing-header";
import { Closing, Footer } from "./landing-page";
import pageStyles from "./landing-page.module.css";
import { Portrait } from "./portrait";
import styles from "./about-page.module.css";

type Slug = World["slug"];

/** The five app tabs, in the founder's words, with what works today. */
const EXPERIENCES: {
  name: string;
  need: string;
  world: Slug;
  line: string;
  status: string;
}[] = [
  {
    name: "GlowFeed",
    need: "Inspire me",
    world: "eyes",
    line: "Looks from every Beauty World, the talent behind them and the services they link to. Photo Looks first.",
    status: "Now",
  },
  {
    name: "Explore",
    need: "Help me find it",
    world: "skin",
    line: "Search across the six Worlds for professionals and services, near you or in a city.",
    status: "Now",
  },
  {
    name: "Create",
    need: "Help me express it",
    world: "makeup",
    line: "One home for authentic content, with contributors credited and eligible services linked. Photo Looks first, more formats later.",
    status: "Now",
  },
  {
    name: "Booking",
    need: "Help me manage it",
    world: "hair",
    line: "Request a time from a Look or a profile. Professionals confirm, decline and complete visits in the same tab.",
    status: "Hair first",
  },
  {
    name: "GlowID",
    need: "Make it mine",
    world: "nails",
    line: "One identity that carries your interests, work and relationships across Worlds.",
    status: "Now",
  },
];

/** Ways to create, from what works today to what comes later. */
const FORMATS: { name: string; src: string; world: Slug; now?: boolean }[] = [
  {
    name: "Photo Looks",
    src: "/styleup/step-discover.webp",
    world: "hair",
    now: true,
  },
  { name: "GlowClips", src: "/styleup/hero-makeup.webp", world: "makeup" },
  { name: "Snips", src: "/styleup/tile-nails.webp", world: "nails" },
  { name: "Client posts", src: "/styleup/tile-skin.webp", world: "skin" },
  { name: "MoodBoards", src: "/styleup/tile-eyes.webp", world: "eyes" },
];

/* The six Worlds on a ring around one GlowID, each joined to every other. */
const RING = WORLDS.map(({ slug, name }, index) => {
  const angle = (index / WORLDS.length) * Math.PI * 2 - Math.PI / 2;
  return {
    slug,
    name,
    x: 200 + Math.cos(angle) * 148,
    y: 200 + Math.sin(angle) * 148,
  };
});
const LINKS = RING.flatMap((a, i) => RING.slice(i + 1).map((b) => [a, b]));

function ConnectedWorlds() {
  return (
    <svg
      className={styles.ring}
      viewBox="0 0 400 400"
      role="img"
      aria-label="The six Beauty Worlds, each joined to the others and to one GlowID at the centre"
    >
      {LINKS.map(([a, b]) => (
        <line
          key={`${a.slug}-${b.slug}`}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          pathLength={1}
          className={styles.link}
        />
      ))}
      {RING.map(({ slug, x, y }) => (
        <line
          key={slug}
          x1={200}
          y1={200}
          x2={x}
          y2={y}
          pathLength={1}
          className={styles.spoke}
          data-world={slug}
        />
      ))}
      <circle cx={200} cy={200} r={54} className={styles.core} />
      <text x={200} y={206} className={styles.coreLabel}>
        GlowID
      </text>
      {RING.map(({ slug, name, x, y }, index) => (
        <g
          key={slug}
          data-world={slug}
          className={styles.node}
          style={{ "--i": index } as CSSProperties}
        >
          <circle cx={x} cy={y} r={40} />
          <text x={x} y={y + 5}>
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** The founder's words and StyleUp's scope: one connected beauty ecosystem. */
export function AboutPage() {
  const router = useRouter();
  const register = (role?: AccountType) => router.push(signupHref("", role));

  return (
    <div id="top" className={pageStyles.landing}>
      <a className={pageStyles.skipLink} href="#main-content">
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content">
        <section className={styles.founder} aria-labelledby="about-heading">
          <div className={styles.layout}>
            <span className={styles.dots} aria-hidden="true">
              {WORLDS.map(({ slug }) => (
                <span key={slug} data-world={slug} />
              ))}
            </span>
            <h1 id="about-heading">Built from Behind the Chair</h1>
            <figure className={styles.quote}>
              <blockquote>
                <p>
                  I started StyleUp because beauty deserves more than fragmented
                  tools. We’re starting with real relationships, listening to
                  professionals and clients, and building a more connected
                  beauty world together.
                </p>
              </blockquote>
              <figcaption>The founder of StyleUp</figcaption>
            </figure>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="about-ecosystem">
          <div className={`${styles.layout} ${styles.ecosystem}`}>
            <div>
              <h2 id="about-ecosystem" className={styles.statement}>
                <span>One ecosystem.</span>{" "}
                <span>Six Beauty World communities.</span>{" "}
                <span>Five experiences.</span> <span>One GlowID.</span>
              </h2>
              <p className={styles.lead}>
                StyleUp is not simply a beauty magazine, social feed, booking
                app or marketplace. It connects inspiration, identity, talent,
                relationships and appointments, and one GlowID carries you
                across all six Worlds.
              </p>
              <p className={styles.lead}>
                A business card introduces someone. A GlowID connects them to an
                entire beauty ecosystem.
              </p>
            </div>
            <ConnectedWorlds />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="about-experiences">
          <div className={styles.layout}>
            <h2 id="about-experiences" className={styles.heading}>
              Five Experiences, One App
            </h2>
            <p className={styles.lead}>
              Each tab answers one need, and all five share the same Looks,
              people and GlowID.
            </p>
            <ul className={styles.experiences}>
              {EXPERIENCES.map(({ name, need, world, line, status }) => (
                <li key={name} data-world={world}>
                  <div>
                    <h3>{name}</h3>
                    <span className={styles.need}>{need}</span>
                  </div>
                  <p>{line}</p>
                  <span
                    className={styles.status}
                    data-later={status === "Later" || undefined}
                  >
                    {status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="about-create">
          <div className={styles.layout}>
            <h2 id="about-create" className={styles.heading}>
              One Home for Authentic Content
            </h2>
            <p className={styles.lead}>
              Professionals start with photo Looks, each linked to a service
              people can request. More ways to create follow, for professionals
              and clients, in every World.
            </p>
            <ul className={styles.formats}>
              {FORMATS.map(({ name, src, world, now }) => (
                <li key={name} data-world={world}>
                  <span className={styles.formatPhoto}>
                    <Portrait
                      src={src}
                      sizes="(min-width: 1000px) 220px, (min-width: 620px) 30vw, 45vw"
                    />
                  </span>
                  <span className={styles.formatLabel}>
                    <strong>{name}</strong>
                    <span data-now={now || undefined}>
                      {now ? "Now" : "Later"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className={`${styles.section} ${styles.worlds}`}
          aria-labelledby="about-worlds"
        >
          <div className={styles.layout}>
            <h2 id="about-worlds" className={styles.heading}>
              Six Beauty World Communities
            </h2>
            <p className={styles.lead}>
              Start with Hair, prove the connection, and expand where the
              evidence supports it. Hair in Brooklyn is the first planned pilot,
              not the limit.
            </p>
            <ul className={styles.worldList}>
              {WORLDS.map(({ slug, name, description }) => (
                <li key={slug} data-world={slug}>
                  <h3>{name}</h3>
                  <p>{description}</p>
                  <span>{slug === "hair" ? "Open first" : "Waitlist"}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Closing onJoin={register} />
      </main>
      <Footer />
    </div>
  );
}
