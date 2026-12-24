"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "@/lib/styleup-api";

import { formatOpening, getFeedPage, type PublicLook } from "./feed-api";
import { LookPhoto, StaticPhoto, useNearView } from "./feed-media";
import { ClientTabs } from "@/components/booking/booking-shared";

import { GlowFeedHeader } from "./glowfeed-header";
import styles from "./glowfeed.module.css";
import { HAIR_PICKS } from "./hair-picks";

const CARD_SIZES = "(min-width: 1024px) 400px, (min-width: 600px) 50vw, 100vw";

type Feed = {
  looks: PublicLook[];
  /** undefined before the first page, null once every page has loaded. */
  cursor: string | null | undefined;
  status: "loading" | "idle" | "error";
  error: string;
};

function useHairFeed() {
  const [feed, setFeed] = useState<Feed>({
    looks: [],
    cursor: undefined,
    status: "loading",
    error: "",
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
    load();
    return () => {
      controller.current?.abort();
      token.current += 1;
      busy.current = false;
    };
  }, [load]);

  return { ...feed, load };
}

function LookCard({ look, index }: { look: PublicLook; index: number }) {
  const cover = [...look.images].sort((a, b) => a.position - b.position)[0];
  const opening = look.booking.nextAvailableAt;
  return (
    <li className={styles.card}>
      <Link href={`/looks/${look.publicId}`} className={styles.cardLink}>
        <span className={styles.cardMedia}>
          {cover && (
            <LookPhoto
              image={cover}
              alt={look.title}
              sizes={CARD_SIZES}
              eager={index < 3}
            />
          )}
          <span className={styles.worldTag} data-world={look.world.slug}>
            {look.world.name}
          </span>
        </span>
        <span className={styles.cardBody}>
          <span className={styles.cardTitle}>{look.title}</span>
          <span className={styles.cardBy}>
            {look.professional.displayName}
            <span className={styles.cardHandle}>
              @{look.professional.glowId}
            </span>
          </span>
          {opening && (
            <span className={styles.cardOpening}>
              Next opening {formatOpening(opening)}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function PickCards({ eager }: { eager: boolean }) {
  return (
    <ul className={styles.grid}>
      {HAIR_PICKS.map((pick, index) => (
        <li key={pick.slug} className={styles.card}>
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
              <span className={styles.worldTag} data-world="hair">
                Hair
              </span>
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
          <span className={styles.cardBody}>
            <span />
            <span />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** GlowFeed: published Hair Looks, newest first, then Hair inspiration. */
export function GlowFeed() {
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
    <div className={styles.page}>
      <GlowFeedHeader />
      <main id="main-content" className={styles.main}>
        <div className={styles.intro}>
          <h1>GlowFeed</h1>
          <p>Hair Looks and the professionals behind them.</p>
          <p className={styles.worldNote}>
            <span className={styles.worldTag} data-world="hair">
              Hair
            </span>
            Hair comes first. Five more Beauty Worlds follow.
          </p>
        </div>

        {hasLooks && (
          <ul className={styles.grid} aria-label="Hair Looks">
            {feed.looks.map((look, index) => (
              <LookCard key={look.publicId} look={look} index={index} />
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
      <ClientTabs />
    </div>
  );
}
