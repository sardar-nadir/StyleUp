"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { WORLDS, type World } from "./content";
import { useCycle, useInView, useMotionAllowed } from "./landing-motion";
import styles from "./landing-sections.module.css";
import { Portrait } from "./portrait";

const PHOTO = {
  fade: "/styleup/hero-hair.webp",
  braids: "/styleup/step-discover.webp",
  barber: "/styleup/step-book.webp",
  noor: "/styleup/step-connect.webp",
  nails: "/styleup/hero-nails.webp",
  nailArt: "/styleup/tile-nails.webp",
  makeup: "/styleup/hero-makeup.webp",
  crimson: "/styleup/tile-makeup.webp",
  skin: "/styleup/tile-skin.webp",
  glow: "/styleup/hero-skin.webp",
  liner: "/styleup/hero-eyes.webp",
  plum: "/styleup/tile-eyes.webp",
  body: "/styleup/hero-body.webp",
} as const;

type Slug = World["slug"];

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICON = {
  glow: "M12 3c.6 4.6 3.4 7.4 8 8-4.6.6-7.4 3.4-8 8-.6-4.6-3.4-7.4-8-8 4.6-.6 7.4-3.4 8-8Z",
  comment: "M5 5h14v10H9l-4 4V5Z",
  share: "M4 12v7h16v-7M12 4v11M8 8l4-4 4 4",
  play: "M8 5v14l11-7L8 5Z",
  calendar: "M5 6h14v14H5zM5 10h14M9 4v4m6-4v4",
  check: "m5 12 5 5 9-10",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
  bag: "M6 8h12l-1 12H7L6 8Zm3 0a3 3 0 0 1 6 0",
};

function WorldDot({ slug }: { slug: Slug }) {
  return <span className={styles.worldDot} data-world={slug} />;
}

function Avatar({
  src,
  slug,
  size,
}: {
  src: string;
  slug?: Slug;
  size?: number;
}) {
  return (
    <span
      className={styles.avatar}
      data-world={slug}
      style={size ? ({ "--size": `${size}px` } as CSSProperties) : undefined}
    >
      <Portrait src={src} sizes={`${size ?? 40}px`} />
    </span>
  );
}

function SectionHead({
  id,
  title,
  children,
  align = "start",
}: {
  id: string;
  title: string;
  children: ReactNode;
  align?: "start" | "center";
}) {
  return (
    <div className={styles.head} data-align={align}>
      <h2 id={id}>{title}</h2>
      <p>{children}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- GlowFeed */

const FEED_TABS = ["Looks", "GlowClips", "Snips"] as const;

const LOOKS: { slug: Slug; src: string; tall?: boolean }[] = [
  { slug: "hair", src: PHOTO.braids, tall: true },
  { slug: "nails", src: PHOTO.nails },
  { slug: "makeup", src: PHOTO.crimson, tall: true },
  { slug: "eyes", src: PHOTO.liner },
  { slug: "skin", src: PHOTO.skin, tall: true },
  { slug: "body", src: PHOTO.body },
  { slug: "hair", src: PHOTO.fade },
  { slug: "eyes", src: PHOTO.plum, tall: true },
];

const SNIPS: { slug: Slug; src: string; time: string }[] = [
  { slug: "makeup", src: PHOTO.makeup, time: "0:14" },
  { slug: "hair", src: PHOTO.barber, time: "0:21" },
  { slug: "nails", src: PHOTO.nailArt, time: "0:09" },
  { slug: "skin", src: PHOTO.glow, time: "0:18" },
  { slug: "eyes", src: PHOTO.plum, time: "0:12" },
  { slug: "body", src: PHOTO.body, time: "0:16" },
];

function FeedScreen({ tab }: { tab: (typeof FEED_TABS)[number] }) {
  if (tab === "Looks") {
    return (
      <div className={styles.looksWindow}>
        {[0, 1].map((column) => {
          const items = LOOKS.filter((_, index) => index % 2 === column);
          return (
            <div key={column} className={styles.looksColumn}>
              {[...items, ...items].map(({ slug, src, tall }, index) => (
                <div key={index} className={styles.lookTile} data-tall={tall}>
                  <Portrait src={src} sizes="140px" />
                  <WorldDot slug={slug} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  if (tab === "Snips") {
    return (
      <div className={styles.snipsGrid}>
        {SNIPS.map(({ slug, src, time }, index) => (
          <div
            key={src}
            className={styles.snipTile}
            style={{ "--i": index } as CSSProperties}
          >
            <Portrait src={src} sizes="140px" />
            <span className={styles.snipTime}>
              <Icon d={ICON.play} size={10} />
              {time}
            </span>
            <WorldDot slug={slug} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={styles.clip} data-world="hair">
      <Portrait src={PHOTO.braids} sizes="300px" />
      <span className={styles.clipProgress} />
      <div className={styles.clipRail}>
        <span className={styles.clipGlow}>
          <Icon d={ICON.glow} />
        </span>
        <span>
          <Icon d={ICON.comment} />
        </span>
        <span>
          <Icon d={ICON.share} />
        </span>
      </div>
      <div className={styles.clipCaption}>
        <strong>Crown braids, start to finish</strong>
        <span>@noorvale · Hair</span>
      </div>
      <div className={styles.clipSheet}>
        <Avatar src={PHOTO.noor} slug="hair" size={36} />
        <span>
          <strong>Noor Vale</strong>
          <small>Braids from $120</small>
        </span>
        <span className={styles.clipBook}>Book</span>
      </div>
    </div>
  );
}

export function GlowFeedSection() {
  const motion = useMotionAllowed();
  const [ref, inView] = useInView<HTMLElement>(0.25);
  const [auto, setAuto] = useState(true);
  const [tab, setTab] = useCycle(
    FEED_TABS.length,
    5200,
    motion && inView && auto,
  );

  return (
    <section
      ref={ref}
      id="glowfeed"
      className={`${styles.section} ${styles.feed}`}
      data-play={inView}
      aria-labelledby="glowfeed-heading"
    >
      <div className={styles.feedLayout}>
        <SectionHead id="glowfeed-heading" title="GlowFeed">
          Every World in one feed. Glow what inspires you, meet who made it and
          book them.
        </SectionHead>
        <div
          className={styles.segmented}
          style={{ "--tab": tab } as CSSProperties}
          role="group"
          aria-label="Content in GlowFeed"
        >
          {FEED_TABS.map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={index === tab}
              onClick={() => {
                setAuto(false);
                setTab(index);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={styles.feedStage}>
          <span className={styles.feedGlow} aria-hidden="true" />
          <div className={styles.phone} aria-hidden="true">
            <div className={styles.screen}>
              <div className={styles.screenTop}>
                <strong>GlowFeed</strong>
                <span className={styles.worldRow}>
                  {WORLDS.map(({ slug }) => (
                    <WorldDot key={slug} slug={slug} />
                  ))}
                </span>
              </div>
              <div className={styles.screenBody}>
                {FEED_TABS.map((label, index) => (
                  <div
                    key={label}
                    className={styles.screenPane}
                    data-active={index === tab || undefined}
                  >
                    <FeedScreen tab={label} />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className={styles.floater} data-pos="look" aria-hidden="true">
            <span className={styles.floaterPhoto}>
              <Portrait src={PHOTO.makeup} sizes="170px" />
            </span>
            <span className={styles.floaterMeta}>
              <WorldDot slug="makeup" />
              Makeup Look
            </span>
          </div>
          <div className={styles.floater} data-pos="pro" aria-hidden="true">
            <Avatar src={PHOTO.noor} slug="hair" size={40} />
            <span>
              <strong>Noor Vale</strong>
              <small>Hair · from this Look</small>
            </span>
            <span className={styles.floaterBook} data-world="hair">
              Book
            </span>
          </div>
          <div className={styles.floater} data-pos="glow" aria-hidden="true">
            <span className={styles.floaterSpark}>
              <Icon d={ICON.glow} size={14} />
            </span>
            Amara Glowed your Look
          </div>
        </div>
        <ul className={styles.feedPoints}>
          <li>
            <span data-world="makeup">
              <Icon d={ICON.glow} />
            </span>
            Glow a Look, GlowClip or Snip
          </li>
          <li>
            <span data-world="hair">
              <Icon d={ICON.calendar} />
            </span>
            Book straight from the post
          </li>
          <li>
            <span data-world="body">
              <Icon d={ICON.bag} />
            </span>
            Shop the products, coming later
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Create */

const CREATE_WORLDS: Slug[] = ["makeup", "eyes"];

export function CreateSection() {
  const motion = useMotionAllowed();
  const [ref, inView] = useInView<HTMLElement>(0.35);
  const [cycled] = useCycle(5, 1800, motion && inView);
  const step = motion ? cycled + 1 : 5;

  return (
    <section
      ref={ref}
      id="create"
      className={`${styles.section} ${styles.create}`}
      aria-labelledby="create-heading"
    >
      <div className={styles.createLayout}>
        <SectionHead id="create-heading" title="Create for Every World">
          Clients and professionals post Looks, GlowClips and Snips, tagged to
          the Worlds and people behind them.
        </SectionHead>
        <div className={styles.composer} data-step={step} aria-hidden="true">
          <div className={styles.composerMedia}>
            <span className={styles.composerEmpty}>
              <Icon d={ICON.image} size={26} />
            </span>
            <div className={styles.composerPhoto}>
              <Portrait
                src={PHOTO.makeup}
                sizes="(min-width: 900px) 220px, 40vw"
              />
            </div>
          </div>
          <div className={styles.composerFields}>
            <div className={styles.composerRow}>
              <small>Post as</small>
              <span className={styles.chips}>
                {FEED_TABS.map((label, index) => (
                  <span key={label} data-on={step >= 2 && index === 0}>
                    {label === "Looks" ? "Look" : label.slice(0, -1)}
                  </span>
                ))}
              </span>
            </div>
            <div className={styles.composerRow}>
              <small>Worlds</small>
              <span className={styles.chips}>
                {WORLDS.map(({ slug, name }) => (
                  <span
                    key={slug}
                    data-world={slug}
                    data-on={step >= 3 && CREATE_WORLDS.includes(slug)}
                    data-tone="world"
                  >
                    {name}
                  </span>
                ))}
              </span>
            </div>
            <div className={styles.composerRow}>
              <small>Tag</small>
              <span className={styles.chips}>
                <span className={styles.tag} data-on={step >= 4}>
                  <Avatar src={PHOTO.crimson} slug="makeup" size={20} />
                  @lumen.artistry
                </span>
              </span>
            </div>
            <span className={styles.postButton} data-on={step >= 5}>
              {step >= 5 ? "Posted" : "Post"}
            </span>
          </div>
          <span className={styles.toast} data-on={step >= 5}>
            <Icon d={ICON.check} size={14} />
            Live in Makeup and Eyes
          </span>
        </div>
        <div className={styles.roles}>
          <article data-world="nails">
            <Avatar src={PHOTO.nails} slug="nails" size={44} />
            <div>
              <h3>Clients</h3>
              <p>Share Looks, keep MoodBoards and ask your Circle.</p>
            </div>
          </article>
          <article data-world="hair" id="professionals">
            <Avatar src={PHOTO.noor} slug="hair" size={44} />
            <div>
              <h3>Professionals</h3>
              <p>Show your work. Every post can lead to a booking.</p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Circles */

const CIRCLE_STEPS = ["Glow", "GlowBack", "Circle"] as const;

const CIRCLES: {
  name: string;
  access: string;
  line: string;
  people: { src: string; slug: Slug }[];
  chip?: string;
}[] = [
  {
    name: "My beauty team",
    access: "Private",
    line: "Your barber, stylist, nail tech and esthetician in one place.",
    people: [
      { src: PHOTO.barber, slug: "hair" },
      { src: PHOTO.noor, slug: "hair" },
      { src: PHOTO.nailArt, slug: "nails" },
      { src: PHOTO.skin, slug: "skin" },
    ],
    chip: "Rebook in one tap",
  },
  {
    name: "Wedding glam",
    access: "Invite only",
    line: "Friends, MoodBoards and honest opinions.",
    people: [
      { src: PHOTO.makeup, slug: "makeup" },
      { src: PHOTO.braids, slug: "hair" },
      { src: PHOTO.plum, slug: "eyes" },
    ],
    chip: "Ask my Circle",
  },
  {
    name: "Studio referrals",
    access: "Professional",
    line: "Trusted pros across Worlds who send clients each other's way.",
    people: [
      { src: PHOTO.fade, slug: "hair" },
      { src: PHOTO.crimson, slug: "makeup" },
      { src: PHOTO.liner, slug: "eyes" },
      { src: PHOTO.body, slug: "body" },
    ],
    chip: "Referred to @lashlab",
  },
  {
    name: "Lash academy",
    access: "Paid",
    line: "Tutorials, perks and members-only content from a pro you love.",
    people: [
      { src: PHOTO.plum, slug: "eyes" },
      { src: PHOTO.glow, slug: "skin" },
      { src: PHOTO.nails, slug: "nails" },
    ],
    chip: "Membership",
  },
];

export function CirclesSection() {
  const motion = useMotionAllowed();
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const [cycled] = useCycle(4, 2000, motion && inView);
  const step = motion ? cycled : 3;

  return (
    <section
      id="circles"
      className={`${styles.section} ${styles.circles}`}
      aria-labelledby="circles-heading"
    >
      <div className={styles.circlesLayout}>
        <SectionHead id="circles-heading" title="Glow, GlowBack, Circle">
          Glow a profile to follow it. When they Glow you back, you are in each
          other&apos;s Circle.
        </SectionHead>
        <div ref={ref} className={styles.bond} data-step={step}>
          <div className={styles.bondStage} aria-hidden="true">
            <span className={styles.bondLine} />
            <span className={styles.bondRing} />
            <span className={styles.bondSpark} />
            <span className={styles.bondPerson} data-side="a">
              <Avatar src={PHOTO.braids} slug="hair" size={84} />
              <small>@amara</small>
            </span>
            <span className={styles.bondPerson} data-side="b">
              <Avatar src={PHOTO.noor} slug="hair" size={84} />
              <small>@noorvale</small>
            </span>
          </div>
          <ol className={styles.bondSteps}>
            {CIRCLE_STEPS.map((label, index) => (
              <li key={label} data-on={step >= index + 1}>
                {label}
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.circleCards}>
          {CIRCLES.map(({ name, access, line, people, chip }) => (
            <article key={name} className={styles.circleCard}>
              <div className={styles.circleTop}>
                <span className={styles.stack}>
                  {people.map(({ src, slug }) => (
                    <Avatar key={src} src={src} slug={slug} size={38} />
                  ))}
                </span>
                <span className={styles.access} data-paid={access === "Paid"}>
                  {access === "Paid" || access === "Private" ? (
                    <Icon d={ICON.lock} size={12} />
                  ) : null}
                  {access}
                </span>
              </div>
              <h3>{name}</h3>
              <p>{line}</p>
              {chip && <span className={styles.circleChip}>{chip}</span>}
            </article>
          ))}
        </div>
        <p className={styles.footnote}>
          Circles roll out after launch; public, private, invite-only and paid
          Circles follow.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ GlowID */

const PROFILE_TABS = ["Looks", "Visits", "Circles"] as const;

export function GlowIDSection({
  handle,
  onRegister,
  onProfessional,
}: {
  handle: string;
  onRegister: () => void;
  onProfessional: () => void;
}) {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const [tab, setTab] = useState(0);

  return (
    <section
      id="glow-id"
      className={`${styles.section} ${styles.glowId}`}
      data-dark
      aria-labelledby="glowid-heading"
    >
      <div className={styles.glowIdPanel}>
        <div className={styles.glowIdCopy}>
          <SectionHead id="glowid-heading" title="One GlowID, Your Whole Story">
            A unique @handle that keeps your profile, Looks, Circles and visit
            history together.
          </SectionHead>
          <div className={styles.glowIdActions}>
            <button
              type="button"
              className={styles.lightButton}
              onClick={onRegister}
            >
              Request Your GlowID
            </button>
            <button
              type="button"
              className={styles.textButton}
              onClick={onProfessional}
            >
              Join as a professional
            </button>
          </div>
        </div>
        <div ref={ref} className={styles.profile} data-play={inView}>
          <div className={styles.profileHead}>
            <span className={styles.profileRing}>
              <Avatar src={PHOTO.braids} size={76} />
            </span>
            <div>
              <strong>Amara Reyes</strong>
              <span className={styles.handle}>@{handle || "amara"}</span>
              <span className={styles.profileWorlds}>
                {(["hair", "nails", "skin"] as const).map((slug) => (
                  <span key={slug} data-world={slug}>
                    {WORLDS.find((world) => world.slug === slug)?.name}
                  </span>
                ))}
              </span>
            </div>
          </div>
          <dl className={styles.stats}>
            <div>
              <dt>Glow</dt>
              <dd>1.2k</dd>
            </div>
            <div>
              <dt>Glowing</dt>
              <dd>318</dd>
            </div>
            <div>
              <dt>Circles</dt>
              <dd>4</dd>
            </div>
          </dl>
          <div
            className={styles.profileTabs}
            role="tablist"
            aria-label="Profile"
          >
            {PROFILE_TABS.map((label, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={`profile-tab-${index}`}
                aria-selected={index === tab}
                aria-controls="profile-panel"
                onClick={() => setTab(index)}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            key={tab}
            id="profile-panel"
            role="tabpanel"
            aria-labelledby={`profile-tab-${tab}`}
            className={styles.profilePanel}
          >
            {tab === 0 && (
              <div className={styles.profileLooks}>
                {[
                  PHOTO.braids,
                  PHOTO.nails,
                  PHOTO.skin,
                  PHOTO.fade,
                  PHOTO.nailArt,
                  PHOTO.glow,
                ].map((src) => (
                  <span key={src}>
                    <Portrait src={src} sizes="110px" />
                  </span>
                ))}
              </div>
            )}
            {tab === 1 && (
              <ul className={styles.visits}>
                <li>
                  <WorldDot slug="hair" />
                  <span>
                    <strong>Silk press</strong>
                    <small>@noorvale · Completed</small>
                  </span>
                  <span className={styles.visitState}>Rebook</span>
                </li>
                <li>
                  <WorldDot slug="hair" />
                  <span>
                    <strong>Cut and styling</strong>
                    <small>@noorvale · Confirmed</small>
                  </span>
                  <span className={styles.visitState} data-tone="soft">
                    Fri 11 AM
                  </span>
                </li>
                <li>
                  <WorldDot slug="nails" />
                  <span>
                    <strong>Gel manicure</strong>
                    <small>@studio.arc · Waitlist</small>
                  </span>
                  <span className={styles.visitState} data-tone="soft">
                    Soon
                  </span>
                </li>
              </ul>
            )}
            {tab === 2 && (
              <ul className={styles.visits}>
                {CIRCLES.slice(0, 3).map(({ name, access, people }) => (
                  <li key={name}>
                    <span className={styles.stack}>
                      {people.slice(0, 3).map(({ src, slug }) => (
                        <Avatar key={src} src={src} slug={slug} size={26} />
                      ))}
                    </span>
                    <span>
                      <strong>{name}</strong>
                      <small>{access}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Booking */

const BOOKING_STEPS = [
  { title: "Request", description: "Choose a service and an open time." },
  {
    title: "Confirmed",
    description:
      "The professional accepts. Reschedule or cancel if plans change.",
  },
  { title: "Completed", description: "The visit joins your private history." },
  {
    title: "Verified Feedback",
    description: "Only completed visits can be reviewed.",
  },
  { title: "Rebook", description: "Same service, same person, a few taps." },
] as const;

/** Each step takes the next World colour, as the mark's dots do. */
const STEP_WORLDS = ["hair", "nails", "makeup", "skin", "eyes"] as const;

const TIMES = ["10 AM", "11 AM", "2 PM"];

function useScrollTimeline() {
  const steps = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const timeline = steps.current;
    if (!timeline) return;
    const items = timeline.querySelectorAll("li");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    let frame = 0;

    const update = () => {
      frame = 0;
      if (!motion.matches) {
        timeline.removeAttribute("data-scroll-timeline");
        return;
      }
      const playhead = window.innerHeight * 0.66;
      const bounds = Array.from(items, (item) => item.getBoundingClientRect());
      items.forEach((item, index) => {
        const { top, bottom } = bounds[index];
        const next = bounds[index + 1]?.top ?? bottom;
        item.style.setProperty(
          "--progress",
          String(clamp((playhead - top) / Math.max(next - top, 1))),
        );
        item.toggleAttribute("data-reached", playhead - top + 4 >= 0);
      });
      timeline.setAttribute("data-scroll-timeline", "");
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(timeline);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return steps;
}

export function BookingSection({
  onExploreHair,
}: {
  onExploreHair: () => void;
}) {
  const steps = useScrollTimeline();
  const [time, setTime] = useState("11 AM");
  const [status, setStatus] = useState<"idle" | "sent" | "confirmed">("idle");

  useEffect(() => {
    if (status !== "sent") return;
    const timer = window.setTimeout(() => setStatus("confirmed"), 1400);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <section
      id="booking"
      className={`${styles.section} ${styles.booking}`}
      data-world="hair"
      aria-labelledby="booking-heading"
    >
      <div className={styles.bookingLayout}>
        <div className={styles.bookingLead}>
          <SectionHead id="booking-heading" title="Book in a Few Taps">
            Request a time from a Look or a profile. Hair is bookable now.
          </SectionHead>
          <div className={styles.bookingCard}>
            <div className={styles.bookingPhoto}>
              <Portrait
                src={PHOTO.barber}
                sizes="(min-width: 900px) 440px, 90vw"
              />
              <span className={styles.bookingBadge}>
                <WorldDot slug="hair" />
                Hair · bookable now
              </span>
            </div>
            <div className={styles.bookingPro}>
              <Avatar src={PHOTO.noor} slug="hair" size={48} />
              <span>
                <strong>Cut and styling</strong>
                <small>Noor Vale · 60 min · $85</small>
              </span>
            </div>
            <fieldset className={styles.times}>
              <legend>Pick a time</legend>
              {TIMES.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="example-time"
                    value={option}
                    checked={time === option}
                    onChange={() => {
                      setTime(option);
                      setStatus("idle");
                    }}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              className={styles.requestButton}
              data-status={status}
              onClick={() => setStatus(status === "idle" ? "sent" : "idle")}
            >
              <span className={styles.requestCheck} aria-hidden="true">
                <Icon d={ICON.check} size={16} />
              </span>
              {status === "idle" && `Request ${time}`}
              {status === "sent" && "Request sent"}
              {status === "confirmed" && `Confirmed for ${time}`}
            </button>
            <p className={styles.bookingStatus} role="status">
              {status === "idle"
                ? "Pick a time and send your request."
                : status === "sent"
                  ? "Noor Vale is reviewing your request."
                  : "Noor Vale accepted. Change or cancel any time."}
            </p>
          </div>
          <button
            type="button"
            className={styles.textLink}
            aria-haspopup="dialog"
            onClick={onExploreHair}
          >
            Explore Hair World
          </button>
        </div>
        <ol ref={steps} className={styles.timeline}>
          {BOOKING_STEPS.map(({ title, description }, index) => (
            <li
              key={title}
              value={index + 1}
              data-world={STEP_WORLDS[index]}
              style={
                {
                  "--next-vivid": `var(--world-${STEP_WORLDS[index + 1] ?? STEP_WORLDS[index]}-vivid)`,
                } as CSSProperties
              }
            >
              <span className={styles.stepNumber} aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
