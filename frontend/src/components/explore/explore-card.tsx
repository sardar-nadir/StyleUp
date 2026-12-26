"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import {
  formatOpening,
  formatPrice,
  signedImageUrl,
} from "@/components/glowfeed/feed-api";
import { LookPhoto, useNearView } from "@/components/glowfeed/feed-media";

import {
  formatDistance,
  startingPrice,
  type DiscoveryProfessional,
} from "./explore-api";
import styles from "./explore.module.css";

const COVER_SIZES = "(min-width: 1280px) 380px, (min-width: 640px) 45vw, 100vw";

/** The professional's own photo, signed when the card nears the screen. */
function Avatar({ pro }: { pro: DiscoveryProfessional }) {
  const [ref, near] = useNearView<HTMLSpanElement>();
  const [url, setUrl] = useState<string | null>();
  const access = pro.profileImage?.accessUrl;

  useEffect(() => {
    if (!access || !near) return;
    let live = true;
    signedImageUrl(access).then(
      (value) => live && setUrl(value?.url ?? null),
      () => live && setUrl(null),
    );
    return () => {
      live = false;
    };
  }, [access, near]);

  return (
    <span ref={ref} className={styles.avatar} aria-hidden="true">
      {url ? (
        <Image
          src={url}
          alt=""
          fill
          sizes="64px"
          unoptimized
          onError={() => setUrl(null)}
        />
      ) : (
        pro.displayName.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

/** One professional: their latest Look, who they are, where, and what next. */
export function ProfessionalCard({
  pro,
  world,
  eager,
}: {
  pro: DiscoveryProfessional;
  /** The World being browsed; otherwise the professional's first. */
  world: string;
  eager: boolean;
}) {
  const shown =
    pro.worlds.find(({ slug }) => slug === world) ?? pro.worlds[0] ?? null;
  const place =
    pro.locations.find(({ isPrimary }) => isPrimary) ?? pro.locations[0];
  const distance = pro.distanceKm ?? place?.distanceKm ?? null;
  const price = startingPrice(pro.services);
  const look = pro.portfolio.latest;
  const specialty = [
    shown?.name,
    pro.services.find((service) => service.world.slug === shown?.slug)?.name ??
      pro.services[0]?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  const bookable = pro.worlds.some(({ bookingEnabled }) => bookingEnabled);

  return (
    <li className={styles.card} data-world={shown?.slug ?? "hair"}>
      <div className={styles.cover}>
        {look ? (
          <Link
            href={`/looks/${look.publicId}`}
            className={styles.coverLink}
            aria-label={`Look: ${look.title}`}
          >
            <LookPhoto
              image={look.cover}
              alt=""
              sizes={COVER_SIZES}
              eager={eager}
            />
          </Link>
        ) : (
          <span className={styles.coverEmpty} aria-hidden="true">
            {pro.displayName.trim().charAt(0).toUpperCase()}
          </span>
        )}
        {shown && <span className={styles.worldTag}>{shown.name}</span>}
      </div>

      <div className={styles.cardBody}>
        <Avatar pro={pro} />
        <h3 className={styles.name}>
          <Link href={`/glowid/${pro.glowId}`}>{pro.displayName}</Link>
        </h3>
        <p className={styles.handle}>
          @{pro.glowId}
          {pro.businessName && <span> at {pro.businessName}</span>}
        </p>
        {specialty && <p className={styles.specialty}>{specialty}</p>}

        <dl className={styles.facts}>
          {place && (
            <div>
              <dt>Location</dt>
              <dd>
                {[place.city, place.region].filter(Boolean).join(", ")}
                {distance !== null && (
                  <span className={styles.distance}>
                    {" "}
                    · {formatDistance(distance)}
                  </span>
                )}
              </dd>
            </div>
          )}
          {price && (
            <div>
              <dt>From</dt>
              <dd>{formatPrice(price.priceMinor, price.currency)}</dd>
            </div>
          )}
          {pro.booking.nextAvailableAt && (
            <div>
              <dt>Next opening</dt>
              <dd>{formatOpening(pro.booking.nextAvailableAt)}</dd>
            </div>
          )}
        </dl>

        <div className={styles.actions}>
          <Link href={`/glowid/${pro.glowId}`} className={styles.secondary}>
            View profile
          </Link>
          {pro.booking.ready ? (
            <Link href={`/book/${pro.slug}`} className={styles.primary}>
              Book
            </Link>
          ) : (
            <span className={styles.soon}>
              {bookable ? "Not taking bookings yet" : "Booking coming soon"}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function CardSkeletons() {
  return (
    <ul className={styles.results} aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <li key={key} className={`${styles.card} ${styles.skeleton}`}>
          <div className={styles.cover} />
          <div className={styles.cardBody}>
            <span />
            <span />
            <span />
          </div>
        </li>
      ))}
    </ul>
  );
}
