"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import { zoneName } from "@/components/booking/booking-time";
import { keepPage, recallPage } from "@/lib/page-cache";
import { errorMessage } from "@/lib/styleup-api";

import { CardBooking } from "./card-booking";
import { getFeedPage, nextOpening, type PublicLook } from "./feed-api";
import {
  KeptPhoto,
  LookPhoto,
  StaticPhoto,
  THUMBNAIL_CROP,
  useNearView,
} from "./feed-media";
import { MemberPage } from "./glowfeed-header";
import styles from "./glowfeed.module.css";
import { HAIR_PICKS } from "./hair-picks";
import { WorldWaitlist } from "./world-waitlist";

const CARD_SIZES = "(min-width: 1200px) 400px, (min-width: 720px) 50vw, 100vw";

type Feed = {
  looks: PublicLook[];
  /** undefined before the first page, null once every page has loaded. */
  cursor: string | null | undefined;
  status: "loading" | "idle" | "error";
  error: string;
};

type Kept = Pick<Feed, "looks" | "cursor">;

/** The newest page on top of what was already loaded, if the two still meet. */
function refreshed(
  { looks, cursor }: Kept,
  page: Awaited<ReturnType<typeof getFeedPage>>,
): Kept {
  const last = page.data.at(-1)?.publicId;
  const at = looks.findIndex((look) => look.publicId === last);
  const rest =
    at < 0
      ? []
      : looks
          .slice(at + 1)
          .filter((look) =>
            page.data.every((fresh) => fresh.publicId !== look.publicId),
          );
  return page.meta.nextCursor && rest.length
    ? { looks: [...page.data, ...rest], cursor }
    : { looks: page.data, cursor: page.meta.nextCursor };
}

function useHairFeed() {
  const [feed, setFeed] = useState<Feed>(() => {
    const kept = recallPage<Kept>("glowfeed");
    return {
      looks: kept?.looks ?? [],
      cursor: kept?.cursor,
      status: kept ? "idle" : "loading",
      error: "",
    };
  });
  const busy = useRef(false);
  /** Identifies the newest request, so a cancelled one cannot clear `busy`. */
  const token = useRef(0);
  const controller = useRef<AbortController>(null);

  const load = useCallback((cursor?: string) => {
    if (busy.current) return;
    busy.current = true;
    const id = ++token.current;
    controller.current = new AbortController();
    const { signal } = controller.current;
    setFeed((current) => ({ ...current, status: "loading", error: "" }));
    getFeedPage(cursor, signal)
      .then(
        ({ data, meta }) =>
          setFeed((current) => ({
            looks: [
              ...current.looks,
              ...data.filter(
                (look) =>
                  !current.looks.some(
                    (seen) => seen.publicId === look.publicId,
                  ),
              ),
            ],
            cursor: meta.nextCursor,
            status: "idle",
            error: "",
          })),
        (cause) => {
          if (signal.aborted) return;
          setFeed((current) => ({
            ...current,
            status: "error",
            error: errorMessage(cause, "We couldn’t load new Looks."),
          }));
        },
      )
      .finally(() => {
        if (token.current === id) busy.current = false;
      });
  }, []);

  useEffect(() => {
    // Opened before in this tab: refresh it quietly. If that fails, the Looks
    // already on screen stay.
    const refresh = new AbortController();
    if (recallPage("glowfeed"))
      getFeedPage(undefined, refresh.signal).then(
        (page) =>
          !refresh.signal.aborted &&
          setFeed((current) => ({ ...current, ...refreshed(current, page) })),
        () => undefined,
      );
    else load();
    return () => {
      refresh.abort();
      controller.current?.abort();
      token.current += 1;
      busy.current = false;
    };
  }, [load]);

  const { looks, cursor, status } = feed;
  useEffect(() => {
    if (status === "idle" && cursor !== undefined)
      keepPage("glowfeed", { looks, cursor } satisfies Kept);
  }, [cursor, looks, status]);

  return { ...feed, load };
}

function LookCard({
  look,
  index,
  signedIn,
}: {
  look: PublicLook;
  index: number;
  signedIn: boolean;
}) {
  const cover = [...look.images].sort((a, b) => a.position - b.position)[0];
  const { glowId, displayName, profileImage } = look.professional;
  const opening = nextOpening(look);
  return (
    <li className={styles.card} data-world={look.world.slug}>
      <Link href={`/looks/${look.publicId}`} className={styles.cardLink}>
        <span className={styles.cardMedia}>
          {cover && (
            <LookPhoto
              image={cover}
              alt=""
              eager={index < 3}
              crop={look.coverCrop ?? THUMBNAIL_CROP}
            />
          )}
          <span className={styles.worldTag}>{look.world.name}</span>
        </span>
        <span className={styles.cardHead}>
          <span className={styles.cardAvatar} aria-hidden="true">
            {displayName.trim().charAt(0).toUpperCase()}
            <KeptPhoto accessUrl={profileImage?.accessUrl} />
          </span>
          <span className={styles.cardBody}>
            <span className={styles.cardTitle}>{look.title}</span>
            <span className={styles.cardHandle}>
              @{glowId}
              {opening && ` · ${zoneName(opening.timezone)}`}
            </span>
          </span>
        </span>
      </Link>
      {look.booking.eligible && <CardBooking look={look} signedIn={signedIn} />}
    </li>
  );
}

function PickCards({ eager }: { eager: boolean }) {
  return (
    <ul className={styles.grid}>
      {HAIR_PICKS.map((pick, index) => (
        <li key={pick.slug} className={styles.card} data-world="hair">
          <Link
            href={`/glowfeed/picks/${pick.slug}`}
            className={styles.cardLink}
          >
            <span className={styles.cardMedia}>
              <StaticPhoto
                src={pick.image.src}
                alt={pick.alt}
                focus={pick.image.focus}
                sizes={CARD_SIZES}
                eager={eager && index < 3}
              />
              <span className={styles.worldTag}>Hair</span>
            </span>
            <span className={styles.cardBody}>
              <span className={styles.cardTitle}>{pick.title}</span>
              <span className={styles.cardAsk}>{pick.ask.join(", ")}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Skeletons() {
  return (
    <ul className={styles.grid} aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <li key={key} className={`${styles.card} ${styles.skeleton}`}>
          <span className={styles.cardMedia} />
          <span className={styles.cardHead}>
            <span className={styles.cardAvatar} />
            <span className={styles.cardBody}>
              <span />
              <span />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** GlowFeed: published Hair Looks, newest first, then Hair inspiration. */
export function GlowFeed() {
  const { account } = useAccount();
  const feed = useHairFeed();
  const [sentinel, near] = useNearView<HTMLDivElement>("900px");
  const { cursor, status, load } = feed;
  const more = typeof cursor === "string";

  useEffect(() => {
    if (near && more && status === "idle") load(cursor);
  }, [cursor, load, more, near, status]);

  const firstLoad = feed.cursor === undefined && status === "loading";
  const exhausted = feed.cursor === null || (status === "error" && !more);
  const hasLooks = feed.looks.length > 0;

  return (
    <MemberPage className={styles.page} guestHeader>
      <main id="main-content" className={styles.main}>
        <div className={styles.intro}>
          <h1>GlowFeed</h1>
          <p>Hair Looks and the professionals behind them.</p>
          <WorldWaitlist />
        </div>

        {hasLooks && (
          <ul className={styles.grid} aria-label="Hair Looks">
            {feed.looks.map((look, index) => (
              <LookCard
                key={look.publicId}
                look={look}
                index={index}
                signedIn={!!account}
              />
            ))}
          </ul>
        )}
        {firstLoad && <Skeletons />}
        {status === "loading" && !firstLoad && (
          <p role="status" className={styles.loadingMore}>
            Loading more Looks…
          </p>
        )}
        {status === "error" && (
          <div className={styles.error} role="alert">
            <p>{feed.error}</p>
            <button
              type="button"
              className={styles.outline}
              onClick={() => load(more ? cursor : undefined)}
            >
              Try again
            </button>
          </div>
        )}
        <div ref={sentinel} aria-hidden="true" />

        {exhausted && (
          <section
            className={styles.picks}
            aria-labelledby="hair-picks-heading"
          >
            <div className={styles.picksHead}>
              <h2 id="hair-picks-heading">
                {hasLooks ? "More Hair inspiration" : "Hair inspiration"}
              </h2>
              <p>
                {hasLooks
                  ? "Picked by StyleUp, to show your stylist."
                  : "Hair professionals are joining StyleUp. Their Looks will appear here first, ready to book. Until then, here are Looks picked by StyleUp."}
              </p>
            </div>
            <PickCards eager={!hasLooks} />
          </section>
        )}
      </main>
    </MemberPage>
  );
}
