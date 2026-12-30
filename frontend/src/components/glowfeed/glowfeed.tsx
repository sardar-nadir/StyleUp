"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import {
  dayKey,
  formatInZone,
  formatTime,
  localDay,
  zoneName,
} from "@/components/booking/booking-time";
import { ActionLink } from "@/components/ui/action";
import { keepPage, recallPage } from "@/lib/page-cache";
import { bookingSignInHref } from "@/lib/return-path";
import { errorMessage } from "@/lib/styleup-api";

import {
  formatOpening,
  getFeedPage,
  lookBookingHref,
  type LookOpening,
  type PublicLook,
} from "./feed-api";
import { LookPhoto, StaticPhoto, useNearView } from "./feed-media";
import { MemberPage } from "./glowfeed-header";
import styles from "./glowfeed.module.css";
import { HAIR_PICKS } from "./hair-picks";
import { WorldWaitlist } from "./world-waitlist";

const CARD_SIZES = "(min-width: 1024px) 400px, (min-width: 600px) 50vw, 100vw";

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
  const href = `/looks/${look.publicId}`;
  return (
    <li className={styles.card}>
      <div className={styles.cardSurface}>
        <Link href={href} className={styles.lookCardLink}>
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
          </span>
        </Link>
        {look.booking.eligible && (
          <CardBooking look={look} href={href} signedIn={signedIn} />
        )}
      </div>
    </li>
  );
}

function CardBooking({
  look,
  href,
  signedIn,
}: {
  look: PublicLook;
  href: string;
  signedIn: boolean;
}) {
  const services = look.services.filter((service) => service.booking.eligible);
  if (!services.length) return null;
  const slots = look.booking.upcomingSlots ?? [];
  const first = slots[0];
  const moreHref = first
    ? lookBookingHref(look.publicId, first.serviceId, { slot: first })
    : undefined;
  const bookHref =
    services.length === 1
      ? (moreHref ?? lookBookingHref(look.publicId, services[0]!.id))
      : `${href}#book-this-look`;
  const opening = look.booking.nextAvailableAt;
  const bookingLink = (path: string) =>
    signedIn ? path : bookingSignInHref(path);
  const slotsByDay = new Map<string, LookOpening[]>();
  for (const slot of slots) {
    const day = dayKey(localDay(slot.timezone, Date.parse(slot.startsAt)));
    const openings = slotsByDay.get(day);
    if (openings) openings.push(slot);
    else slotsByDay.set(day, [slot]);
  }

  return (
    <div className={styles.cardBooking} data-world={look.world.slug}>
      {first ? (
        [...slotsByDay].map(([day, openings]) => {
          const { timezone, startsAt } = openings[0]!;
          const date = formatInZone(timezone, startsAt, {
            weekday: "short",
            month: "short",
            day: "numeric",
          });
          return (
            <div key={day} className={styles.cardSlotDay}>
              <p className={styles.cardOpening}>
                <time dateTime={day}>{date}</time>
              </p>
              <ul
                className={styles.cardSlots}
                aria-label={`${date} · ${zoneName(timezone)}`}
              >
                {openings.map((slot) => {
                  const time = formatTime(slot.timezone, slot.startsAt);
                  const service =
                    services.length > 1
                      ? services.find(({ id }) => id === slot.serviceId)?.name
                      : undefined;
                  return (
                    <li key={slot.startsAt}>
                      <Link
                        href={bookingLink(
                          lookBookingHref(look.publicId, slot.serviceId, {
                            slot,
                            select: true,
                          }),
                        )}
                        aria-label={
                          service ? `${time} for ${service}` : undefined
                        }
                      >
                        <time dateTime={slot.startsAt}>{time}</time>
                      </Link>
                      {service && <small>{service}</small>}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      ) : opening ? (
        <p className={styles.cardOpening}>
          Next opening {formatOpening(opening)}
        </p>
      ) : null}
      <div className={styles.cardActions}>
        <ActionLink
          href={bookingLink(bookHref)}
          className={styles.cardBook}
          aria-label={`Book ${look.title}`}
        >
          Book
        </ActionLink>
        {moreHref && (
          <Link
            href={bookingLink(moreHref)}
            className={styles.cardSeeMore}
            aria-label={`See more times for ${look.title}`}
          >
            See more
          </Link>
        )}
      </div>
    </div>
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
