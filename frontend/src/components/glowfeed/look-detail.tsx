"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { Loading } from "@/components/ui/loading";
import { errorMessage, RequestError } from "@/lib/styleup-api";

import { getProfessional } from "@/components/booking/booking-api";
import { useRemote } from "@/components/booking/booking-shared";
import { LookBooking } from "@/components/booking/look-booking";
import { StudioPhoto } from "@/components/studio/studio-shell";

import { getLook, LOOK_ID, type PublicLook } from "./feed-api";
import { LookPhoto, StaticPhoto } from "./feed-media";
import { MemberPage } from "./glowfeed-header";
import styles from "./glowfeed.module.css";
import type { HairPick } from "./hair-picks";
import { ShareButton } from "./share-button";

const PHOTO_SIZES = "(min-width: 960px) 700px, 100vw";

function BackLink() {
  return (
    <Link href="/glowfeed" className={styles.back}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M10 3 5 8l5 5" />
      </svg>
      GlowFeed
    </Link>
  );
}

/** Photo on the left (first on phones) and the Look's details beside it. */
function LookLayout({
  media,
  children,
}: {
  media?: ReactNode;
  children: ReactNode;
}) {
  return (
    <MemberPage className={styles.page}>
      <main
        id="main-content"
        className={styles.look}
        data-single={media ? undefined : true}
      >
        <BackLink />
        {media && <div className={styles.lookMedia}>{media}</div>}
        <div className={styles.lookPanel}>{children}</div>
      </main>
    </MemberPage>
  );
}

function Gallery({ look }: { look: PublicLook }) {
  const images = [...look.images].sort((a, b) => a.position - b.position);
  const [shown, setShown] = useState(0);
  return (
    <div className={styles.gallery}>
      <div
        className={styles.galleryTrack}
        onScroll={(event) => {
          const track = event.currentTarget;
          setShown(Math.round(track.scrollLeft / track.clientWidth));
        }}
      >
        {images.map((image, index) => (
          <div key={image.id} className={styles.gallerySlide}>
            <LookPhoto
              image={image}
              alt={
                images.length > 1
                  ? `${look.title}, photo ${index + 1} of ${images.length}`
                  : look.title
              }
              sizes={PHOTO_SIZES}
              eager={index === 0}
            />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <span className={styles.galleryDots} aria-hidden="true">
          {images.map((image, index) => (
            <span key={image.id} data-on={index === shown || undefined} />
          ))}
        </span>
      )}
    </div>
  );
}

type LookState =
  | { status: "loading" }
  | { status: "ready"; look: PublicLook }
  | { status: "missing" }
  | { status: "error"; message: string };

/** A professional's published Look, read from the public Look API. */
export function LookDetail({ publicId }: { publicId: string }) {
  const valid = LOOK_ID.test(publicId);
  const [state, setState] = useState<LookState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    getLook(publicId, controller.signal).then(
      (look) => setState({ status: "ready", look }),
      (cause) => {
        if (controller.signal.aborted) return;
        const missing = cause instanceof RequestError && cause.status === 404;
        setState((shown) =>
          missing
            ? { status: "missing" }
            : // A failed refresh keeps the Look that is already on screen.
              shown.status === "ready"
              ? shown
              : {
                  status: "error",
                  message: errorMessage(cause, "We couldn’t load this Look."),
                },
        );
      },
    );
    return () => controller.abort();
  }, [attempt, publicId, valid]);

  const current: LookState = valid ? state : { status: "missing" };

  if (current.status !== "ready") {
    return (
      <LookLayout
        media={
          current.status === "loading" ? (
            <span className={styles.photo} />
          ) : undefined
        }
      >
        {current.status === "loading" && <Loading label="Loading this Look…" />}
        {current.status === "missing" && (
          <>
            <h1 className={styles.lookTitle}>This Look isn’t available</h1>
            <p className={styles.lookText}>
              It may have been unpublished or removed by the professional.
            </p>
          </>
        )}
        {current.status === "error" && (
          <div className={styles.error} role="alert">
            <p>{current.message}</p>
            <button
              type="button"
              className={styles.outline}
              onClick={() => {
                setState({ status: "loading" });
                setAttempt(attempt + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
      </LookLayout>
    );
  }

  return (
    <ReadyLook
      look={current.look}
      // Its next opening changes once a time is requested.
      onBooked={() => setAttempt(attempt + 1)}
    />
  );
}

function ReadyLook({
  look,
  onBooked,
}: {
  look: PublicLook;
  onBooked: () => void;
}) {
  const { slug, glowId, displayName } = look.professional;
  // Their photo and time zone, and what the booking steps need.
  const professional = useRemote(
    slug,
    (signal) => getProfessional(slug, signal),
    "We couldn’t load this professional.",
  );
  const [state] = professional;
  return (
    <LookLayout media={<Gallery look={look} />}>
      <span className={styles.worldTag} data-world={look.world.slug}>
        {look.world.name} World
      </span>
      <h1 className={styles.lookTitle}>{look.title}</h1>
      <Link href={`/p/${slug}`} className={styles.lookPro}>
        <StudioPhoto
          name={displayName}
          accessUrl={
            state.status === "ready" ? state.data.avatar?.accessUrl : undefined
          }
          sizes="46px"
          className={styles.lookAvatar}
        />
        <span className={styles.lookProName}>
          {displayName} <span className={styles.cardHandle}>@{glowId}</span>
        </span>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </Link>
      {look.description && (
        <p className={styles.lookText}>{look.description}</p>
      )}
      <LookBooking
        look={look}
        professional={professional}
        onBooked={onBooked}
      />
      <ShareLook title={look.title} />
    </LookLayout>
  );
}

function ShareLook({ title }: { title: string }) {
  return (
    <ShareButton
      title={title}
      className={styles.shareLook}
      label={
        <>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="6" cy="12" r="2.6" />
            <circle cx="17.5" cy="5.5" r="2.6" />
            <circle cx="17.5" cy="18.5" r="2.6" />
            <path d="m8.4 10.7 6.8-3.9m-6.8 6.5 6.8 3.9" />
          </svg>
          Share this Look
        </>
      }
    />
  );
}

/** A Hair pick: inspiration picked by StyleUp, with what to ask for. */
export function PickDetail({ pick }: { pick: HairPick }) {
  return (
    <LookLayout
      media={
        <StaticPhoto
          src={pick.image.src}
          alt={pick.alt}
          focus={pick.image.focus}
          sizes={PHOTO_SIZES}
          eager
        />
      }
    >
      <span className={styles.worldTag} data-world="hair">
        Hair World
      </span>
      <h1 className={styles.lookTitle}>{pick.title}</h1>
      <p className={styles.lookBy}>Picked by StyleUp</p>
      <p className={styles.lookText}>{pick.description}</p>
      <section className={styles.ask} aria-labelledby="ask-heading">
        <h2 id="ask-heading">What to ask for</h2>
        <ul>
          {pick.ask.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <p className={styles.lookNote}>
        Hair professionals’ own Looks appear first in GlowFeed, ready to book.
      </p>
      <ShareLook title={pick.title} />
    </LookLayout>
  );
}
