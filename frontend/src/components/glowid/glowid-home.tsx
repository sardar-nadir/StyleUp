"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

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
import { Edit, Settings } from "@/components/studio/owner-profile";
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
import { PublicCard, Sparkles } from "./public-card";
import { ShareSheet } from "./share-sheet";

async function loadHome(signal: AbortSignal) {
  const [profile, next] = await Promise.all([
    getClient(signal),
    // The card still works when bookings can't be read.
    listBookings({ view: "upcoming", limit: "1" }, signal).then(
      ({ data }) => data[0] ?? null,
      () => undefined,
    ),
  ]);
  return { profile, next };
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
  next,
  account,
}: {
  profile: ClientProfile;
  account: Account;
  next: Booking | null | undefined;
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
  const [open, setOpen] = useState<"profile" | "worlds" | "settings">();
  const now = useNow();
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

        {next !== undefined && (
          <Link
            href={next ? `/bookings/${next.id}` : "/glowfeed"}
            className={styles.next}
          >
            <span>
              <strong>{next ? next.service.name : "No upcoming visit"}</strong>
              {next
                ? `${formatInZone(zoneOf(next), next.startsAt, { weekday: "short", day: "numeric", month: "short" })}, ${formatTime(zoneOf(next), next.startsAt)}. ${statusLabel(next, now)}`
                : "Find a Look in GlowFeed"}
            </span>
            <Arrow />
          </Link>
        )}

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

        <ul className={styles.actions}>
          <Action href="/bookings" label="Bookings" world="hair">
            <rect x="4" y="5" width="16" height="15" rx="3" />
            <path d="M8 3v4M16 3v4M8.5 13l2.5 2.5 4.5-5" />
          </Action>
          <Action href="/bookings/haircuts" label="Haircuts" world="eyes">
            <circle cx="6" cy="6.5" r="2.5" />
            <circle cx="6" cy="17.5" r="2.5" />
            <path d="M8.2 8L20 17M8.2 16L20 7" />
          </Action>
          <Action
            onClick={() => setOpen("settings")}
            label="Settings"
            world="nails"
          >
            <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
            <circle cx="16" cy="7" r="2.5" />
            <circle cx="8" cy="17" r="2.5" />
          </Action>
        </ul>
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
          {open === "settings" && (
            <Settings account={account}>
              <Visibility profile={profile} onProfile={setProfile} />
            </Settings>
          )}
        </Panel>
      )}
    </div>
  );
}

function Action({
  href,
  onClick,
  label,
  world,
  children,
}: {
  href?: string;
  onClick?: () => void;
  label: string;
  world: string;
  children: ReactNode;
}) {
  const content = (
    <>
      <span data-world={world}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          {children}
        </svg>
      </span>
      {label}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={styles.action}>
          {content}
        </Link>
      ) : (
        <button type="button" className={styles.action} onClick={onClick}>
          {content}
        </button>
      )}
    </li>
  );
}
