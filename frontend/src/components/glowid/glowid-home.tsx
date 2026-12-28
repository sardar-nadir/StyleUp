"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";

import { SignOutButton } from "@/components/auth/sign-out";
import { Loading } from "@/components/ui/loading";
import {
  listBookings,
  statusLabel,
  type Booking,
} from "@/components/booking/booking-api";
import {
  ClientTabs,
  useNow,
  useRemote,
} from "@/components/booking/booking-shared";
import { formatInZone, formatTime } from "@/components/booking/booking-time";
import { zoneOf } from "@/components/booking/my-bookings";
import { WORLDS } from "@/components/landing/content";
import { AccountSettings, Edit } from "@/components/studio/owner-profile";
import { Panel } from "@/components/studio/panel";
import { QrCode } from "@/components/studio/qr-code";
import type { Account } from "@/lib/styleup-api";
import {
  Arrow,
  ErrorNote,
  StudioPhoto,
} from "@/components/studio/studio-shell";

import { getClient, shortUrl, type ClientProfile } from "./client-api";
import { EditProfile, EditWorlds, Visibility } from "./client-editors";
import styles from "./glowid.module.css";
import { Haircuts } from "./haircuts";
import { PublicCard, Sparkles } from "./public-card";
import { ShareSheet } from "./share-sheet";

async function loadHome(signal: AbortSignal) {
  const [profile, visits] = await Promise.all([
    getClient(signal),
    // The card still works when bookings can't be read.
    listBookings({ view: "upcoming", limit: "3" }, signal).then(
      ({ data }) => data,
      () => undefined,
    ),
  ]);
  return { profile, visits };
}

/**
 * A client's own GlowID: their card, editable in place, with their QR code and
 * visits. "View as public" shows the card others get.
 */
export function GlowIdHome({ account }: { account: Account }) {
  const [state, retry] = useRemote(
    "glowid",
    loadHome,
    "We couldn’t load your GlowID.",
    "glowid",
  );
  return (
    // The blend covers the room under the bottom tabs too, not just the card.
    <div className={`world-blend ${styles.page}`}>
      <main className={styles.home}>
        <div className={styles.homeInner}>
          <header className={styles.homeTop}>
            <h1>GlowID</h1>
            <nav aria-label="StyleUp" className={styles.homeNav}>
              <Link href="/glowfeed">GlowFeed</Link>
              <Link href="/bookings">Bookings</Link>
            </nav>
            <SignOutButton role={account.role} />
          </header>
          {state.status === "ready" ? (
            <Home {...state.data} account={account} />
          ) : state.status === "loading" ? (
            <Loading label="Loading your GlowID…" />
          ) : (
            <ErrorNote
              message={
                state.status === "error"
                  ? state.message
                  : "We couldn’t find your GlowID."
              }
              retry={retry}
            />
          )}
        </div>
      </main>
      <ClientTabs />
    </div>
  );
}

function Home({
  profile: initial,
  visits,
  account,
}: {
  profile: ClientProfile;
  account: Account;
  visits: Booking[] | undefined;
}) {
  const [profile, setProfile] = useState(initial);
  // A quiet refresh of the page brings a newer copy.
  const [latest, setLatest] = useState(initial);
  if (latest !== initial) {
    setLatest(initial);
    setProfile(initial);
  }
  const [sharing, setSharing] = useState(false);
  const [asPublic, setAsPublic] = useState(false);
  const [open, setOpen] = useState<"profile" | "worlds">();
  const worlds = WORLDS.filter(({ slug }) => profile.worlds.includes(slug));

  if (asPublic)
    return (
      <div className={styles.publicView}>
        <PublicCard client={profile} heading="h2" />
        {!profile.isPublic && (
          <p>Your profile is private, so only you can see this.</p>
        )}
        <button
          type="button"
          className={styles.white}
          onClick={() => setAsPublic(false)}
        >
          Exit public view
        </button>
      </div>
    );

  return (
    <div className={styles.homeGrid}>
      <section className={styles.glow} aria-label="Your GlowID card">
        <span className={styles.cardEdit}>
          <Edit label="Edit profile" onClick={() => setOpen("profile")} />
        </span>
        <Sparkles />
        <StudioPhoto
          accessUrl={profile.avatar?.accessUrl}
          name={profile.displayName}
          sizes="160px"
          className={styles.portrait!}
        />
        <h2 className={styles.name}>{profile.displayName}</h2>
        <p className={styles.handle}>
          @{profile.glowId}
          {profile.city && ` · ${profile.city}`}
        </p>
        {profile.bio ? (
          <p className={styles.bio}>{profile.bio}</p>
        ) : (
          <button
            type="button"
            className={styles.addBio}
            onClick={() => setOpen("profile")}
          >
            + Add a bio
          </button>
        )}
        <button
          type="button"
          className={styles.code}
          onClick={() => setSharing(true)}
        >
          <span className={styles.codeImage}>
            <QrCode
              value={profile.shareUrl}
              label={`QR code for ${shortUrl(profile.shareUrl)}`}
            />
          </span>
          <span>
            <strong>Your GlowID</strong>
            {profile.isPublic
              ? `Scan to open @${profile.glowId}.`
              : "Private for now. Share it to let this code open."}
          </span>
        </button>
      </section>

      <div className={styles.homeSide}>
        <div className={styles.pair}>
          <button
            type="button"
            className={styles.white}
            onClick={() => setAsPublic(true)}
          >
            View as public
          </button>
          <button
            type="button"
            className={styles.ghost}
            onClick={() => setSharing(true)}
          >
            Share
          </button>
        </div>

        <section className={styles.block}>
          <div>
            <h2>Beauty Worlds</h2>
            <Edit
              label="Edit Beauty Worlds"
              onClick={() => setOpen("worlds")}
            />
          </div>
          {worlds.length ? (
            <ul className={styles.worlds}>
              {worlds.map(({ slug, name }) => (
                <li key={slug} data-world={slug}>
                  {name}
                </li>
              ))}
            </ul>
          ) : (
            <p>Choose the Worlds you want to follow.</p>
          )}
        </section>

        <Sections account={account} visits={visits}>
          <Visibility profile={profile} onProfile={setProfile} />
        </Sections>
      </div>
      <ShareSheet
        profile={profile}
        onProfile={setProfile}
        open={sharing}
        onClose={() => setSharing(false)}
      />
      {open && (
        <Panel label="Edit your GlowID" onClose={() => setOpen(undefined)}>
          {open === "profile" && (
            <EditProfile profile={profile} onProfile={setProfile} />
          )}
          {open === "worlds" && (
            <EditWorlds profile={profile} onProfile={setProfile} />
          )}
        </Panel>
      )}
    </div>
  );
}

const SECTIONS = [
  {
    key: "bookings",
    label: "Bookings",
    world: "hair",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M8 3v4M16 3v4M8.5 13l2.5 2.5 4.5-5" />
      </>
    ),
  },
  {
    key: "haircuts",
    label: "Haircuts",
    world: "eyes",
    icon: (
      <>
        <circle cx="6" cy="6.5" r="2.5" />
        <circle cx="6" cy="17.5" r="2.5" />
        <path d="M8.2 8L20 17M8.2 16L20 7" />
      </>
    ),
  },
  {
    key: "settings",
    label: "Settings",
    world: "nails",
    icon: (
      <>
        <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
        <circle cx="16" cy="7" r="2.5" />
        <circle cx="8" cy="17" r="2.5" />
      </>
    ),
  },
] as const;
type SectionKey = (typeof SECTIONS)[number]["key"];

/** Bookings, haircuts and settings: the chosen one opens right below. */
function Sections({
  account,
  visits,
  children,
}: {
  account: Account;
  visits: Booking[] | undefined;
  children: ReactNode;
}) {
  // The address keeps the choice, so coming back from a visit restores it.
  const [current, setCurrent] = useState<SectionKey>(
    () =>
      SECTIONS.find(({ key }) => window.location.hash === `#${key}`)?.key ??
      "bookings",
  );
  const id = useId();
  const box = useRef<HTMLDivElement>(null);

  function choose(key: SectionKey) {
    setCurrent(key);
    window.history.replaceState(null, "", `#${key}`);
    // On phones the section can open below the screen.
    requestAnimationFrame(() =>
      box.current?.scrollIntoView({ block: "nearest" }),
    );
  }

  return (
    <div className={styles.sections} ref={box}>
      <div className={styles.actions} role="tablist" aria-label="Your account">
        {SECTIONS.map(({ key, label, world, icon }, i) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${id}-${key}`}
            aria-controls={`${id}-panel`}
            aria-selected={current === key}
            tabIndex={current === key ? 0 : -1}
            className={styles.action}
            data-world={world}
            onClick={() => choose(key)}
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? SECTIONS.length - 1
                    : 0;
              if (!step) return;
              event.preventDefault();
              const next = SECTIONS[(i + step) % SECTIONS.length]!.key;
              choose(next);
              document.getElementById(`${id}-${next}`)?.focus();
            }}
          >
            <span>
              <svg
                viewBox="0 0 24 24"
                width="24"
                height="24"
                aria-hidden="true"
              >
                {icon}
              </svg>
            </span>
            {label}
          </button>
        ))}
      </div>
      <section
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${current}`}
        className={styles.panel}
      >
        {current === "bookings" && <Visits visits={visits} />}
        {current === "haircuts" && <Haircuts />}
        {current === "settings" && (
          <AccountSettings account={account}>{children}</AccountSettings>
        )}
      </section>
    </div>
  );
}

/** The next visits, and the way to all of them. */
function Visits({ visits }: { visits: Booking[] | undefined }) {
  const now = useNow();
  return (
    <>
      {visits?.map((visit) => (
        <Link
          key={visit.id}
          href={`/bookings/${visit.id}`}
          className={styles.next}
        >
          <span>
            <strong>{visit.service.name}</strong>
            {`${formatInZone(zoneOf(visit), visit.startsAt, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime(zoneOf(visit), visit.startsAt)}. ${statusLabel(visit, now)}`}
          </span>
          <Arrow />
        </Link>
      ))}
      {!visits?.length && (
        <Link href="/glowfeed" className={styles.next}>
          <span>
            <strong>
              {visits ? "No upcoming visit" : "We couldn’t load your visits"}
            </strong>
            Find a Look in GlowFeed
          </span>
          <Arrow />
        </Link>
      )}
      <Link href="/bookings" className={styles.allVisits}>
        All bookings
      </Link>
    </>
  );
}
