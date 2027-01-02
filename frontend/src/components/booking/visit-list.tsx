import Link from "next/link";
import type { ReactNode } from "react";

import { formatInZone, formatTime } from "./booking-time";
import styles from "./visit-list.module.css";

/**
 * The parts Appointments (professionals) and Bookings (clients) share, so one
 * visit reads the same on both sides.
 */

export function ViewTabs<Key extends string>({
  label,
  panel,
  views,
  current,
  onSelect,
}: {
  label: string;
  /** The id of the panel these tabs fill; each tab's id starts with it. */
  panel: string;
  views: readonly { key: Key; label: string }[];
  current: Key;
  onSelect: (key: Key) => void;
}) {
  return (
    <div className={styles.tabs} role="tablist" aria-label={label}>
      {views.map((view) => (
        <button
          key={view.key}
          type="button"
          role="tab"
          id={`${panel}-${view.key}`}
          aria-selected={current === view.key}
          aria-controls={panel}
          className={styles.tab}
          onClick={() => onSelect(view.key)}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}

/** A bordered group above the list: the visits that come first. */
export function VisitCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h2 id={id} className={styles.heading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Visits in rows. `id` names the list by its heading. */
export function VisitList({
  id,
  title,
  label,
  inCard,
  children,
}: {
  id?: string;
  title?: string;
  label?: string;
  inCard?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {title && (
        <h2 id={id} className={styles.listHeading}>
          {title}
        </h2>
      )}
      <ul
        className={styles.list}
        data-card={inCard || undefined}
        aria-labelledby={title ? id : undefined}
        aria-label={title ? undefined : label}
      >
        {children}
      </ul>
    </>
  );
}

export function VisitRow({
  href,
  zone,
  startsAt,
  endsAt,
  service,
  person,
  details,
  note,
  status,
  children,
}: {
  href: string;
  zone: string;
  startsAt: string;
  endsAt: string;
  service: string;
  person?: string | null;
  /** The place and the price. */
  details: string;
  note?: string;
  status?: { key: string; label: string };
  /** What can be done with the visit from the list. */
  children?: ReactNode;
}) {
  return (
    <li className={styles.row}>
      <span className={styles.date}>
        {formatInZone(zone, startsAt, { day: "numeric" })}{" "}
        <small>{formatInZone(zone, startsAt, { month: "short" })}</small>
      </span>
      <div className={styles.who}>
        <Link href={href} className={styles.service}>
          {service}
          <span className="sr-only">, open details</span>
        </Link>
        {person && <span className={styles.person}>{person}</span>}
      </div>
      <div className={styles.when}>
        <span>
          {formatInZone(zone, startsAt, { weekday: "short" })},{" "}
          {formatTime(zone, startsAt)}–{formatTime(zone, endsAt)}
        </span>
        <span>{details}</span>
        {note && <span className={styles.note}>{note}</span>}
      </div>
      <div className={styles.end}>
        {status && <StatusPill status={status} />}
        {children}
      </div>
    </li>
  );
}

export function StatusPill({
  status,
}: {
  status: { key: string; label: string };
}) {
  return (
    <span className={styles.pill} data-status={status.key}>
      {status.label}
    </span>
  );
}

/** Nothing here yet: what will appear, and what to do meanwhile. */
export function NoVisits({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <svg
        width="52"
        height="52"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="16" rx="2.5" />
        <path d="M3 10h18M8 2.5V7M16 2.5V7" />
      </svg>
      <h2 className={styles.emptyTitle}>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
