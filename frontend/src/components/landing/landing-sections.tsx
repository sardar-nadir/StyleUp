"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import type { AccountType } from "@/lib/styleup-api";

import { WORLDS, type World } from "./content";
import { useCycle, useInView, useMotionAllowed } from "./landing-motion";
import styles from "./landing-sections.module.css";
import { HandleField } from "./landing-previews";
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
        <span className={styles.clipBook}>Request</span>
      </div>
    </div>
  );
}

/** One example, followed from the Look to the next visit. */
function Journey() {
  return (
    <div className={styles.journey}>
      <h3 id="journey-heading">From a Look to the chair</h3>
      <ol aria-labelledby="journey-heading">
        <li>
          <span className={styles.journeyPhoto}>
            <Portrait
              src={PHOTO.braids}
              sizes="(min-width: 1000px) 270px, (min-width: 620px) 44vw, 90vw"
            />
          </span>
          <h4>Discover</h4>
          <p>Crown braids by @noorvale, in Hair.</p>
        </li>
        <li>
          <span className={styles.journeyPanel}>
            <Avatar src={PHOTO.noor} slug="hair" size={64} />
            <strong>Noor Vale</strong>
            <span>Crown braids</span>
            <span>120 min · $120</span>
          </span>
          <h4>Connect</h4>
          <p>See the service, its price and how long it takes.</p>
        </li>
        <li>
          <span className={styles.journeyPanel}>
            <strong>Friday</strong>
            <span className={styles.journeyTimes}>
              <span>10 AM</span>
              <span data-on="true">11 AM</span>
              <span>2 PM</span>
            </span>
            <span>Noor confirms or declines</span>
          </span>
          <h4>Request</h4>
          <p>Pick an open time. You need a GlowID here, not before.</p>
        </li>
        <li>
          <span className={styles.journeyPanel}>
            <span className={styles.journeyDone}>
              <Icon d={ICON.check} size={22} />
            </span>
            <strong>Visit completed</strong>
            <span>Private to you and Noor</span>
          </span>
          <h4>Return</h4>
          <p>Book the same service again from your visits.</p>
        </li>
      </ol>
      <p className={styles.exampleNote}>
        Example people, prices and times. Photo Looks come first; GlowClips,
        Snips and Glow come later.
      </p>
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
        <SectionHead id="glowfeed-heading" title="Inspiration You Can Act On.">
          GlowFeed shows you Looks, the talent behind them and the services that
          bring your inspiration to life.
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
              <Portrait src={PHOTO.braids} sizes="170px" />
            </span>
            <span className={styles.floaterMeta}>
              <WorldDot slug="hair" />
              Crown braids
            </span>
          </div>
          <div className={styles.floater} data-pos="pro" aria-hidden="true">
            <Avatar src={PHOTO.noor} slug="hair" size={40} />
            <span>
              <strong>Noor Vale</strong>
              <small>Hair · made this Look</small>
            </span>
            <span className={styles.floaterBook} data-world="hair">
              Request
            </span>
          </div>
          <div className={styles.floater} data-pos="glow" aria-hidden="true">
            <span className={styles.floaterSpark}>
              <Icon d={ICON.calendar} size={14} />
            </span>
            Next opening Fri 11 AM
          </div>
        </div>
        <ul className={styles.feedPoints}>
          <li>
            <span data-world="makeup">
              <Icon d={ICON.image} />
            </span>
            Browse without an account
          </li>
          <li>
            <span data-world="hair">
              <Icon d={ICON.calendar} />
            </span>
            Request a service when the Look has one linked
          </li>
          <li>
            <span data-world="body">
              <Icon d={ICON.bag} />
            </span>
            Shopping comes later
          </li>
          <li className={styles.feedAction}>
            <Link href="/glowfeed">Open GlowFeed</Link>
          </li>
        </ul>
      </div>
      <Journey />
    </section>
  );
}

/* ----------------------------------------------------------------- Explore */

export function ExploreSection({
  onWorld,
}: {
  onWorld: (world: World) => void;
}) {
  return (
    <section
      id="explore"
      className={`${styles.section} ${styles.explore}`}
      aria-labelledby="explore-heading"
    >
      <div className={styles.exploreLayout}>
        <SectionHead id="explore-heading" title="Find What You’re After">
          GlowFeed is for inspiration. Explore will be for finding a Look, a
          professional or a service on purpose. Search is still being built, so
          start with a World.
        </SectionHead>
        <ul className={styles.exploreWorlds}>
          {WORLDS.map((world) => (
            <li key={world.slug}>
              <button
                type="button"
                data-world={world.slug}
                aria-haspopup="dialog"
                onClick={() => onWorld(world)}
              >
                <strong>{world.name}</strong>
                <span>
                  {world.slug === "hair"
                    ? "See professionals"
                    : "Join the waitlist"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Create */

const CREATE_WORLDS: Slug[] = ["hair"];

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
          Professionals publish photo Looks and link the services people can
          request. Hair is open first.
        </SectionHead>
        <div className={styles.composer} data-step={step} aria-hidden="true">
          <div className={styles.composerMedia}>
            <span className={styles.composerEmpty}>
              <Icon d={ICON.image} size={26} />
            </span>
            <div className={styles.composerPhoto}>
              <Portrait
                src={PHOTO.braids}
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
              <small>World</small>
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
              <small>Service</small>
              <span className={styles.chips}>
                <span className={styles.tag} data-on={step >= 4}>
                  <WorldDot slug="hair" />
                  Crown braids · $120
                </span>
              </span>
            </div>
            <span className={styles.postButton} data-on={step >= 5}>
              {step >= 5 ? "Published" : "Publish Look"}
            </span>
          </div>
          <span className={styles.toast} data-on={step >= 5}>
            <Icon d={ICON.check} size={14} />
            Live in Hair
          </span>
        </div>
        <div className={styles.roles}>
          <article data-world="nails">
            <Avatar src={PHOTO.nails} slug="nails" size={44} />
            <div>
              <h3>Clients</h3>
              <p>Browse Looks today. Posting and MoodBoards come later.</p>
            </div>
          </article>
          <article data-world="hair">
            <Avatar src={PHOTO.noor} slug="hair" size={44} />
            <div>
              <h3>Professionals</h3>
              <p>Publish your work and link it to a service you offer.</p>
            </div>
          </article>
          <p className={styles.exampleNote}>
            Example Look. GlowClips and Snips come later.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Circles */

const CIRCLE_STEPS = ["Ask", "Accept", "Connected"] as const;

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
    chip: "Your trusted pros",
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
    chip: "Shared referrals",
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
        <SectionHead id="circles-heading" title="Beauty Circles">
          A connection counts once both people agree. From there you can invite
          each other into a Circle, and every invitation is a separate yes.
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
          Example people. Circles roll out after launch, and private,
          professional and paid Circles follow. Joining one never shares your
          visits, books for you or links you to a shop.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ GlowID */

const PREVIEWS = [
  {
    role: "CLIENT",
    label: "Client",
    name: "Amara Reyes",
    handle: "amara",
    photo: PHOTO.braids,
    worlds: ["hair", "nails", "skin"],
    rows: [
      { slug: "hair", title: "Your visits", note: "Private to you" },
      { slug: "eyes", title: "Book again", note: "From past visits" },
      { slug: "nails", title: "Your city and Worlds", note: "You choose" },
      { slug: "skin", title: "MoodBoards, beauty team", note: "Later" },
    ],
  },
  {
    role: "PROFESSIONAL",
    label: "Professional",
    name: "Noor Vale",
    handle: "noorvale",
    photo: PHOTO.noor,
    worlds: ["hair"],
    rows: [
      { slug: "hair", title: "Services and prices", note: "Public" },
      { slug: "eyes", title: "Open times", note: "From your hours" },
      { slug: "nails", title: "Share link and QR code", note: "Yours" },
    ],
  },
] as const;

export function GlowIDSection({
  handle,
  onHandle,
  onRegister,
}: {
  handle: string;
  onHandle: (value: string) => void;
  onRegister: (role: AccountType) => void;
}) {
  const [ref, inView] = useInView<HTMLDivElement>(0.3);
  const [tab, setTab] = useState(0);
  const preview = PREVIEWS[tab];

  return (
    <section
      id="glow-id"
      className={`${styles.section} ${styles.glowId}`}
      data-dark
      aria-labelledby="glowid-heading"
    >
      <div className={styles.glowIdPanel}>
        <div className={styles.glowIdCopy}>
          <SectionHead
            id="glowid-heading"
            title="Your Beauty Identity. Everywhere You Go."
          >
            One GlowID for your interests, your work and your visits. A
            professional’s page stays theirs if they change shops.
          </SectionHead>
          <form
            className={styles.glowIdForm}
            onSubmit={(event) => {
              event.preventDefault();
              onRegister(preview.role);
            }}
          >
            <HandleField
              id="glowid-handle"
              handle={handle}
              onHandle={onHandle}
            />
            <button type="submit" className={styles.lightButton}>
              Request Your GlowID
            </button>
          </form>
          <p className={styles.glowIdNote}>
            This is a request, not a reservation. We check the handle and save
            it when you create your account.
          </p>
        </div>
        <div ref={ref} className={styles.profile} data-play={inView}>
          <div
            className={styles.profileTabs}
            role="group"
            aria-label="Preview a GlowID as"
          >
            {PREVIEWS.map(({ label }, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={index === tab}
                onClick={() => setTab(index)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={styles.profileHead}>
            <span className={styles.profileRing}>
              <Avatar src={preview.photo} size={76} />
            </span>
            <div>
              <strong>{preview.name}</strong>
              <span className={styles.handle}>@{handle || preview.handle}</span>
              <span className={styles.profileWorlds}>
                {preview.worlds.map((slug) => (
                  <span key={slug} data-world={slug}>
                    {WORLDS.find((world) => world.slug === slug)?.name}
                  </span>
                ))}
              </span>
            </div>
          </div>
          <div key={tab} className={styles.profilePanel}>
            {preview.role === "PROFESSIONAL" && (
              <div className={styles.profileLooks}>
                {[PHOTO.braids, PHOTO.fade, PHOTO.barber].map((src) => (
                  <span key={src}>
                    <Portrait src={src} sizes="110px" />
                  </span>
                ))}
              </div>
            )}
            <ul className={styles.visits}>
              {preview.rows.map(({ slug, title, note }) => (
                <li key={title}>
                  <WorldDot slug={slug} />
                  <span>
                    <strong>{title}</strong>
                  </span>
                  <span className={styles.visitState} data-tone="soft">
                    {note}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className={styles.exampleNote}>Example profile</p>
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
      "The professional accepts and you get the address. Cancel any time before it starts.",
  },
  { title: "Completed", description: "The visit joins your private history." },
  {
    title: "Verified Feedback",
    description: "Planned for later, for completed visits only.",
  },
  {
    title: "Rebook",
    description: "Start again with the same service and person.",
  },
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

/** The same Booking tab from the professional's side. */
function ProfessionalDay() {
  return (
    <div className={styles.bookingDay}>
      <strong>Friday</strong>
      <ul className={styles.visits}>
        {[
          { time: "10 AM", what: "Cut and styling", state: "Confirmed" },
          { time: "11 AM", what: "Crown braids", state: "New request" },
          { time: "2 PM", what: "Open", state: "" },
        ].map(({ time, what, state }) => (
          <li key={time}>
            <small>{time}</small>
            <span>
              <strong>{what}</strong>
            </span>
            {state && (
              <span
                className={styles.visitState}
                data-tone={state === "Confirmed" ? "soft" : undefined}
              >
                {state}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p>
        Set your services, prices and hours. Confirm or decline each request,
        then mark visits completed. Walk-ins come later.
      </p>
    </div>
  );
}

export function BookingSection({
  onExploreHair,
}: {
  onExploreHair: () => void;
}) {
  const steps = useScrollTimeline();
  const [time, setTime] = useState("11 AM");
  const [status, setStatus] = useState<"idle" | "sent" | "confirmed">("idle");
  const [view, setView] = useState(0);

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
            Request a time from a Look or a profile and pay at the shop. Hair
            comes first, with a pilot planned in Brooklyn.
          </SectionHead>
          <div
            className={`${styles.segmented} ${styles.bookingViews}`}
            style={{ "--tab": view, "--count": 2 } as CSSProperties}
            role="group"
            aria-label="Show booking as"
          >
            {["Client", "Professional"].map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={index === view}
                onClick={() => setView(index)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={styles.bookingCard}>
            <div className={styles.bookingPhoto}>
              <Portrait
                src={PHOTO.barber}
                sizes="(min-width: 900px) 440px, 90vw"
              />
              <span className={styles.bookingBadge}>
                <WorldDot slug="hair" />
                Example
              </span>
            </div>
            {view === 1 ? (
              <ProfessionalDay />
            ) : (
              <div className={styles.bookingClient}>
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
                      : "Noor Vale accepted. Cancel any time before it starts."}
                </p>
              </div>
            )}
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

/* ----------------------------------------------------------- Professionals */

const BENEFITS = [
  {
    title: "A page that stays yours",
    text: "Your GlowID, Looks and services belong to you, whichever shop you work in.",
  },
  {
    title: "Looks that lead somewhere",
    text: "Link a Look to a service so people can request what they just saw.",
  },
  {
    title: "Clients who come back",
    text: "Your past clients can book the same service again from their visits.",
  },
  {
    title: "Room to grow",
    text: "More ways to earn come later, once professionals show us what helps.",
  },
] as const;

export function ProfessionalsSection({ onJoin }: { onJoin: () => void }) {
  return (
    <section
      id="professionals"
      className={`${styles.section} ${styles.pros}`}
      aria-labelledby="professionals-heading"
    >
      <div className={styles.prosLayout}>
        <div className={styles.prosPhoto}>
          <Portrait src={PHOTO.noor} sizes="(min-width: 900px) 460px, 92vw" />
        </div>
        <div>
          <SectionHead
            id="professionals-heading"
            title="Your Craft. Your Business. Your World."
          >
            Showcase your talent, manage your bookings, build trusted
            relationships and grow your beauty business.
          </SectionHead>
          <dl className={styles.benefits}>
            {BENEFITS.map(({ title, text }) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className={styles.inkButton} onClick={onJoin}>
            Join as a Professional
          </button>
          <p className={styles.prosNote}>
            You can join without giving up the tools you already use.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Founder */

export function FounderSection() {
  return (
    <section
      id="founder"
      className={`${styles.section} ${styles.founder}`}
      aria-labelledby="founder-heading"
    >
      <figure className={styles.founderLayout}>
        <h2 id="founder-heading">Built from Behind the Chair</h2>
        <blockquote>
          I started StyleUp because beauty deserves more than fragmented tools.
          We’re starting with real relationships, listening to professionals and
          clients, and building a more connected beauty world together.
        </blockquote>
        <figcaption>The founder of StyleUp</figcaption>
      </figure>
    </section>
  );
}
