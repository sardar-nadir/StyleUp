"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type UIEvent,
} from "react";

import type { GlowIdEntry } from "@/components/auth/use-glow-id";
import type { AccountType } from "@/lib/styleup-api";

import { EXPLORE_HAIR, WORLDS, type World } from "./content";
import { useCycle, useInView, useMotionAllowed } from "./landing-motion";
import styles from "./landing-sections.module.css";
import { HandleField } from "./landing-previews";
import { Portrait } from "./portrait";
import { useSignedIn } from "./use-signed-in";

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
          <small>Example price: from $120</small>
        </span>
        <span className={styles.clipBook}>Request</span>
      </div>
    </div>
  );
}

/** A row that phones swipe one whole card at a time, and the card in view. */
function useSwipeRow<T extends HTMLElement>(count: number) {
  const ref = useRef<T>(null);
  const [current, setCurrent] = useState(0);
  const last = count - 1;
  return {
    current,
    /** For the row itself. */
    row: {
      ref,
      onScroll: ({
        currentTarget: { scrollLeft, scrollWidth, clientWidth },
      }: UIEvent<T>) =>
        setCurrent(
          Math.round(
            (scrollLeft / Math.max(1, scrollWidth - clientWidth)) * last,
          ),
        ),
    },
    show(index: number) {
      const { scrollWidth = 0, clientWidth = 0 } = ref.current ?? {};
      ref.current?.scrollTo({
        left: ((scrollWidth - clientWidth) * index) / last,
      });
    },
  };
}

/** Says that more cards follow and which one is in view; also moves to them. */
function SwipeDots({
  labels,
  current,
  onShow,
}: {
  labels: readonly string[];
  current: number;
  onShow: (index: number) => void;
}) {
  return (
    <div className={styles.swipeDots}>
      {labels.map((label, index) => (
        <button
          key={label}
          type="button"
          aria-label={`Show ${label}`}
          aria-current={index === current ? "step" : undefined}
          onClick={() => onShow(index)}
        />
      ))}
    </div>
  );
}

const JOURNEY_STEPS = ["Discover", "Connect", "Request", "Return"] as const;

/**
 * One example, followed from the Look to the next visit. Phones show one whole
 * step per swipe; the dots say where you are and also move between steps.
 */
export function JourneySection() {
  const { row, current, show } = useSwipeRow<HTMLOListElement>(
    JOURNEY_STEPS.length,
  );

  return (
    <section className={styles.section} aria-labelledby="journey-heading">
      <div className={styles.journey}>
        <h2 id="journey-heading">From a Look to the chair</h2>
        <p id="journey-example" className={styles.previewNote}>
          Example profile, price, availability and visits.
        </p>
        <ol
          {...row}
          className={styles.swipeRow}
          tabIndex={0}
          aria-labelledby="journey-heading"
          aria-describedby="journey-example"
        >
          <li>
            <span className={styles.journeyPhoto}>
              <Portrait
                src={PHOTO.braids}
                sizes="(min-width: 1000px) 270px, (min-width: 620px) 44vw, 90vw"
              />
            </span>
            <h3>Discover</h3>
            <p>Crown braids by @noorvale, in Hair.</p>
          </li>
          <li>
            <span className={styles.journeyPanel}>
              <Avatar src={PHOTO.noor} slug="hair" size={64} />
              <strong>Noor Vale</strong>
              <span>Crown braids</span>
              <span>120 min · $120</span>
            </span>
            <h3>Connect</h3>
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
            <h3>Request</h3>
            <p>Pick an open time, then sign in to send your request.</p>
          </li>
          <li>
            <span className={styles.journeyPanel}>
              <span className={styles.journeyDone}>
                <Icon d={ICON.check} size={22} />
              </span>
              <strong>Visit completed</strong>
              <span>Private to you and Noor</span>
            </span>
            <h3>Return</h3>
            <p>Book the same service again from your visits.</p>
          </li>
        </ol>
        <SwipeDots labels={JOURNEY_STEPS} current={current} onShow={show} />
      </div>
    </section>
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
          Discover Looks and the talent behind them on GlowFeed. Turn eligible
          Looks into real appointments.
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
          {/* The photos stay put instead of following the cursor as a copy. */}
          <div
            className={styles.phone}
            aria-hidden="true"
            onDragStart={(event) => event.preventDefault()}
          >
            <div className={styles.screen}>
              <div className={styles.screenTop}>
                <strong>GlowFeed preview</strong>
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
        </div>
        <ul className={styles.feedPoints}>
          <li>
            <span data-world="makeup">
              <Icon d={ICON.image} />
            </span>
            Browse Looks on GlowFeed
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
              <small>Example service and price</small>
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
            Published in demo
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
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Circles */

const CIRCLE_STEPS = ["Glow", "GlowBack", "Circle"] as const;

const CIRCLES: {
  name: string;
  world: Slug;
  access: string;
  line: string;
  people: { src: string; slug: Slug }[];
  chip?: string;
}[] = [
  {
    name: "My beauty team",
    world: "nails",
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
    world: "makeup",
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
    world: "skin",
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
    world: "eyes",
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
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const { row, current, show } = useSwipeRow<HTMLDivElement>(CIRCLES.length);

  return (
    <section
      id="circles"
      className={`${styles.section} ${styles.circles}`}
      aria-labelledby="circles-heading"
    >
      <div className={styles.circlesLayout}>
        <SectionHead id="circles-heading" title="Beauty Circles">
          Glow a profile to follow it. When they GlowBack, you’re in each
          other’s Circle. The profiles and Circles shown here are examples.
        </SectionHead>
        {/* Plays once and rests on Circle. Nobody moves: a line grows from
            each side and a check joins them. */}
        <div ref={ref} className={styles.bond} data-play={inView}>
          <div className={styles.bondStage} aria-hidden="true">
            <span className={styles.bondRing} />
            <span className={styles.bondLine} />
            <span className={styles.bondCheck}>
              <Icon d={ICON.check} size={18} />
            </span>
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
            {CIRCLE_STEPS.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ol>
        </div>
        <div className={styles.circleExamples}>
          <div
            {...row}
            className={`${styles.swipeRow} ${styles.circleCards}`}
            role="region"
            aria-label="Example Beauty Circles"
            tabIndex={0}
          >
            {CIRCLES.map(({ name, world, access, line, people, chip }) => (
              <article
                key={name}
                className={styles.circleCard}
                data-world={world}
              >
                <div className={styles.circleTop}>
                  <span className={styles.stack}>
                    {people.map(({ src, slug }) => (
                      <Avatar key={src} src={src} slug={slug} size={38} />
                    ))}
                  </span>
                  <span className={styles.access}>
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
          <SwipeDots
            labels={CIRCLES.map(({ name }) => name)}
            current={current}
            onShow={show}
          />
        </div>
        <p className={styles.footnote}>
          Circles roll out after launch, and private, professional and paid
          Circles follow. Joining one never shares your visits, books for you or
          links you to a shop.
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
  glowId,
  onRequestGlowId,
}: {
  glowId: GlowIdEntry;
  onRequestGlowId: (form: HTMLFormElement, role: AccountType) => void;
}) {
  const { signedIn, path } = useSignedIn();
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
          {signedIn ? (
            <div className={styles.glowIdForm}>
              <Link href={path} className={styles.lightButton}>
                Your GlowID
              </Link>
            </div>
          ) : (
            <>
              <form
                className={styles.glowIdForm}
                onSubmit={(event) => {
                  event.preventDefault();
                  onRequestGlowId(event.currentTarget, preview.role);
                }}
              >
                <HandleField id="glowid-handle" glowId={glowId} />
                <button type="submit" className={styles.lightButton}>
                  Request Your GlowID
                </button>
              </form>
              <p className={styles.glowIdNote}>
                This is a request, not a reservation. We save the handle when
                you create your account.
              </p>
            </>
          )}
        </div>
        <div ref={ref} className={styles.profile} data-play={inView}>
          <p id="glowid-preview-note" className={styles.previewNote}>
            Example GlowID profile
          </p>
          <div
            className={styles.profileTabs}
            role="group"
            aria-label="Preview a GlowID as"
            aria-describedby="glowid-preview-note"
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
              <span className={styles.handle}>
                @{glowId.handle || preview.handle}
              </span>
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
    description:
      "Example step. Verified feedback is planned for completed visits.",
  },
  {
    title: "Rebook",
    description: "Start again with the same service and person.",
  },
] as const;

/** Each step takes the next World colour, as the mark's dots do. */
const STEP_WORLDS = ["hair", "nails", "makeup", "skin", "eyes"] as const;

const TIMES = ["10 AM", "11 AM", "2 PM"];

/** Scroll distance after the section locks, before the line starts. */
const PIN_HOLD = 0.08;
/** Share of the locked scroll the line takes; the rest holds the last step. */
const PIN_DRAW = 0.8;

/**
 * Fills the connector between booking steps as the page scrolls. When the
 * whole section fits on the screen, it locks in place first and the scroll
 * draws the line from step to step; otherwise the line fills as the steps
 * pass the lower third of the screen. Reduced motion shows every line drawn.
 */
function useScrollTimeline() {
  const section = useRef<HTMLElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const root = section.current;
    const content = layout.current;
    const timeline = steps.current;
    if (!root || !content || !timeline) return;
    const items = timeline.querySelectorAll("li");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const wide = window.matchMedia("(min-width: 900px)");
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    let frame = 0;

    const mark = (index: number, progress: number, reached: boolean) => {
      items[index].style.setProperty("--progress", String(progress));
      items[index].toggleAttribute("data-reached", reached);
    };

    const update = () => {
      frame = 0;
      if (!motion.matches) {
        root.removeAttribute("data-pinned");
        timeline.removeAttribute("data-scroll-timeline");
        return;
      }
      const header =
        parseFloat(
          getComputedStyle(root).getPropertyValue("--header-height"),
        ) || 0;
      const fits =
        wide.matches &&
        content.offsetHeight + header + 24 <= window.innerHeight;
      root.toggleAttribute("data-pinned", fits);

      if (fits) {
        const { top, height } = root.getBoundingClientRect();
        const locked = clamp(-top / Math.max(height - window.innerHeight, 1));
        const drawn =
          clamp((locked - PIN_HOLD) / PIN_DRAW) * (items.length - 1);
        items.forEach((_, index) =>
          mark(index, clamp(drawn - index), drawn >= index - 0.02),
        );
      } else {
        const playhead = window.innerHeight * 0.66;
        const bounds = Array.from(items, (item) =>
          item.getBoundingClientRect(),
        );
        items.forEach((_, index) => {
          const { top, bottom } = bounds[index];
          const next = bounds[index + 1]?.top ?? bottom;
          mark(
            index,
            clamp((playhead - top) / Math.max(next - top, 1)),
            playhead - top + 4 >= 0,
          );
        });
      }
      timeline.setAttribute("data-scroll-timeline", "");
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(content);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    wide.addEventListener("change", schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      wide.removeEventListener("change", schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return { section, layout, steps };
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

export function BookingSection() {
  const { section, layout, steps } = useScrollTimeline();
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
      ref={section}
      id="booking"
      className={`${styles.section} ${styles.booking}`}
      data-world="hair"
      aria-labelledby="booking-heading"
    >
      <div className={styles.bookingStage}>
        <div ref={layout} className={styles.bookingLayout}>
          <div className={styles.bookingLead}>
            <SectionHead id="booking-heading" title="Book in a Few Taps">
              {/* Both lines share one cell, so switching never moves the page. */}
              <span className={styles.viewStack}>
                <span data-active={view === 0}>
                  Request a time from a Look or a profile and pay at the shop.
                  Hair comes first, with a pilot planned in Brooklyn.
                </span>
                <span data-active={view === 1}>
                  Your craft. Your business. Your world. Showcase your talent,
                  manage your bookings and build trusted relationships. Past
                  clients can book the same service again from their visits.
                </span>
              </span>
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
                  Booking demo
                </span>
              </div>
              <div className={styles.viewStack}>
                <div
                  className={styles.bookingClient}
                  data-active={view === 0}
                  inert={view !== 0}
                >
                  <div className={styles.bookingPro}>
                    <Avatar src={PHOTO.noor} slug="hair" size={48} />
                    <span>
                      <strong>Cut and styling</strong>
                      <small>Noor Vale · 60 min · $85</small>
                    </span>
                  </div>
                  <fieldset className={styles.times}>
                    <legend>Pick an example time</legend>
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
                    onClick={() =>
                      setStatus(status === "idle" ? "sent" : "idle")
                    }
                  >
                    <span className={styles.requestCheck} aria-hidden="true">
                      <Icon d={ICON.check} size={16} />
                    </span>
                    {status === "idle" && `Request ${time}`}
                    {status === "sent" && "Demo request sent"}
                    {status === "confirmed" && `Demo confirmed for ${time}`}
                  </button>
                  <p className={styles.bookingStatus} role="status">
                    {status === "idle"
                      ? "Try a booking request with this sample profile and price."
                      : status === "sent"
                        ? "In this demo, Noor Vale is reviewing the request."
                        : "In this demo, Noor Vale accepted the request."}
                  </p>
                </div>
                <div data-active={view === 1} inert={view !== 1}>
                  <ProfessionalDay />
                </div>
              </div>
            </div>
          </div>
          <div className={styles.bookingSteps}>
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
            <Link href={EXPLORE_HAIR} className={styles.textLink}>
              Explore Hair World
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
