"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { errorMessage, RequestError } from "@/lib/styleup-api";

import {
  formatOpening,
  formatPrice,
  getLook,
  LOOK_ID,
  type PublicLook,
} from "./feed-api";
import { LookPhoto, StaticPhoto } from "./feed-media";
import { GlowFeedHeader } from "./glowfeed-header";
import styles from "./glowfeed.module.css";
import type { HairPick } from "./hair-picks";
import { ShareButton } from "./share-button";

const PHOTO_SIZES = "(min-width: 960px) 55vw, 100vw";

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

/** Photo on the left (on top on phones) and the Look's details beside it. */
function LookLayout({
  media,
  children,
}: {
  media?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <GlowFeedHeader />
      <main
        id="main-content"
        className={styles.look}
        data-single={media ? undefined : true}
      >
        {media && <div className={styles.lookMedia}>{media}</div>}
        <div className={styles.lookPanel}>
          <BackLink />
          {children}
        </div>
      </main>
    </div>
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

function Services({ look }: { look: PublicLook }) {
  if (!look.services.length) return null;
  return (
    <section className={styles.services} aria-labelledby="services-heading">
      <h2 id="services-heading">Services</h2>
      <ul>
        {look.services.map((service) => (
          <li key={service.id}>
            <span className={styles.serviceName}>{service.name}</span>
            <span className={styles.serviceFacts}>
              {service.durationMinutes} min
              <strong>
                {formatPrice(service.priceMinor, service.currency)}
              </strong>
            </span>
            {service.booking.nextAvailableAt && (
              <span className={styles.serviceOpening}>
                Next opening {formatOpening(service.booking.nextAvailableAt)}
              </span>
            )}
            {service.booking.eligible && (
              <Link
                className={styles.serviceBook}
                href={`/book/${look.professional.slug}?look=${look.publicId}&service=${service.id}&step=time`}
              >
                Book this Look
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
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
        setState(
          cause instanceof RequestError && cause.status === 404
            ? { status: "missing" }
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
        {current.status === "loading" && (
          <p role="status" className={styles.lookStatus}>
            Loading this Look…
          </p>
        )}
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

  const { look } = current;
  return (
    <LookLayout media={<Gallery look={look} />}>
      <span className={styles.worldTag} data-world={look.world.slug}>
        {look.world.name}
      </span>
      <h1 className={styles.lookTitle}>{look.title}</h1>
      <p className={styles.lookBy}>
        <Link
          href={`/p/${look.professional.slug}`}
          className={styles.lookByLink}
        >
          {look.professional.displayName}
        </Link>
        <span className={styles.cardHandle}>@{look.professional.glowId}</span>
      </p>
      {look.description && (
        <p className={styles.lookText}>{look.description}</p>
      )}
      <Services look={look} />
      <ShareButton title={look.title} />
    </LookLayout>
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
        Hair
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
      <ShareButton title={pick.title} />
    </LookLayout>
  );
}
