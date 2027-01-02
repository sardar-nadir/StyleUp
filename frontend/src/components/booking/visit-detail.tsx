import type { ReactNode } from "react";

import { LookPhoto } from "@/components/glowfeed/feed-media";

import type { BookingReference } from "./booking-api";
import { formatInZone, formatTime, zoneName } from "./booking-time";
import styles from "./visit-detail.module.css";

/**
 * One visit in full, shared by the professional's appointment and the client's
 * booking: the details in a card, the reference photos beside them on desktop,
 * then anything else (`children`) under the card.
 */
export function VisitDetail({
  zone,
  startsAt,
  endsAt,
  progress,
  facts,
  note,
  actions,
  photos,
  children,
}: {
  zone: string;
  startsAt: string;
  endsAt: string;
  progress?: ReactNode;
  /** Label and value; a fact without a value is left out. */
  facts: [label: string, value: ReactNode][];
  note?: ReactNode;
  /** Shown here on phones; on desktop they belong beside the page title. */
  actions?: ReactNode;
  photos?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <section className={styles.card} aria-label="Details">
          <p className={styles.when}>
            <span className={styles.day}>
              {formatInZone(zone, startsAt, { day: "numeric" })}
            </span>{" "}
            <span className={styles.time}>
              <strong>
                {formatInZone(zone, startsAt, { weekday: "long" })},{" "}
                {formatInZone(zone, startsAt, { month: "long" })}
              </strong>
              <span>
                {formatTime(zone, startsAt)}–{formatTime(zone, endsAt)}
              </span>
              <small>{zoneName(zone)}</small>
            </span>
          </p>
          {progress}
          <dl className={styles.facts}>
            {facts
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
        </section>
        {note}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
      {photos}
      {children && <div className={styles.rest}>{children}</div>}
    </div>
  );
}

export function VisitPhotos({
  title,
  references,
  describe,
}: {
  title: string;
  references: BookingReference[];
  describe: (reference: BookingReference) => { alt: string; caption: string };
}) {
  if (!references.length) return null;
  return (
    <section className={styles.photos} aria-labelledby="photos-title">
      <h2 id="photos-title" className={styles.heading}>
        {title}
      </h2>
      <ul>
        {references.map((reference) => {
          const { alt, caption } = describe(reference);
          return (
            <li key={reference.mediaId}>
              <span className={styles.photo}>
                <LookPhoto
                  image={{
                    id: reference.mediaId,
                    position: reference.position,
                    accessUrl: reference.accessUrl,
                  }}
                  alt={alt}
                  sizes="(min-width: 960px) 400px, 90vw"
                  eager
                />
              </span>
              <span>{caption}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What happened to the visit, oldest first; the last step is where it stands. */
export function VisitHistory({
  steps,
}: {
  steps: { label: string; at?: string }[];
}) {
  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title" className={styles.heading}>
        History
      </h2>
      <ol className={styles.history}>
        {steps.map((step, index) => (
          <li key={index}>
            <span>{step.label}</span>
            {step.at && <small>{step.at}</small>}
          </li>
        ))}
      </ol>
    </section>
  );
}
