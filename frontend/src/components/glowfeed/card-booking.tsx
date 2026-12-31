"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { getBookingEntry, getSlots } from "@/components/booking/booking-api";
import { useNow, useRemote } from "@/components/booking/booking-shared";
import {
  addDays,
  dayKey,
  formatDay,
  formatTime,
  localDay,
  startOfDay,
  zoneName,
} from "@/components/booking/booking-time";
import { ActionLink } from "@/components/ui/action";
import { bookingSignInHref } from "@/lib/return-path";

import { lookBookingHref, type LookService, type PublicLook } from "./feed-api";
import { useNearView } from "./feed-media";
import styles from "./glowfeed.module.css";

const PREVIEW_DAYS = 7;
const PREVIEW_TIMES = 8;

type BookingTarget = {
  locationId: string;
  timezone: string;
  firstOpening: string | null;
};

export function CardBooking({
  look,
  signedIn,
}: {
  look: PublicLook;
  signedIn: boolean;
}) {
  const [ref, near] = useNearView<HTMLDivElement>("160px");
  const services = look.services.filter(({ booking }) => booking.eligible);
  const opening = look.booking.upcomingSlots?.find((slot) =>
    services.some(({ id }) => id === slot.serviceId),
  );
  const service =
    services.find(({ id }) => id === opening?.serviceId) ?? services[0];
  const [entry, retryEntry] = useRemote(
    near && service && !opening ? `${look.publicId}:${service.id}` : null,
    (signal) =>
      getBookingEntry(
        look.professional.slug,
        service!.id,
        look.publicId,
        signal,
      ),
    "We couldn’t load booking options.",
  );
  if (!service) return null;

  // Use the service and location of the next opening. The Look page still
  // offers every service and location attached to the Look.
  let target: BookingTarget | undefined;
  if (opening) {
    target = {
      locationId: opening.locationId,
      timezone: opening.timezone,
      firstOpening: opening.startsAt,
    };
  } else if (entry.status === "ready") {
    const { locations, professional, nextAvailableAt } = entry.data;
    const location =
      locations.find(({ isPrimary }) => isPrimary) ?? locations[0];
    if (location)
      target = {
        locationId: location.id,
        timezone: professional.timezone,
        firstOpening: nextAvailableAt,
      };
  }

  const more = `/looks/${encodeURIComponent(look.publicId)}#book-this-look`;
  const defaultBooking =
    services.length > 1 ? more : lookBookingHref(look.publicId, service.id);
  return (
    <div ref={ref} className={styles.cardBooking} data-world={look.world.slug}>
      {target ? (
        <CardTimes
          key={`${service.id}:${target.locationId}:${target.timezone}`}
          look={look}
          service={service}
          target={target}
          near={near}
          signedIn={signedIn}
          otherServices={services.length > 1}
          more={more}
        />
      ) : (
        <>
          {entry.status === "error" && (
            <div className={styles.cardSlotStatus}>
              <p role="status">Couldn’t load booking options.</p>
              <button type="button" onClick={retryEntry}>
                Try again
              </button>
            </div>
          )}
          <BookingActions
            title={look.title}
            book={defaultBooking}
            more={more}
            signedIn={signedIn}
          />
        </>
      )}
    </div>
  );
}

function CardTimes({
  look,
  service,
  target,
  near,
  signedIn,
  otherServices,
  more,
}: {
  look: PublicLook;
  service: LookService;
  target: BookingTarget;
  near: boolean;
  signedIn: boolean;
  otherServices: boolean;
  more: string;
}) {
  const { timezone, locationId, firstOpening } = target;
  const now = useNow();
  const today = localDay(timezone, now);
  const [date, setDate] = useState("");
  const [start, setStart] = useState<string>();
  const rail = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: PREVIEW_DAYS }, (_, offset) =>
    addDays(today, offset),
  );
  const firstDate =
    firstOpening && Date.parse(firstOpening) >= now
      ? dayKey(localDay(timezone, Date.parse(firstOpening)))
      : undefined;
  const day =
    days.find((option) => dayKey(option) === (date || firstDate)) ?? today;
  const selectedDate = dayKey(day);
  const [availability, retry] = useRemote(
    near
      ? `${look.publicId}:${service.id}:${locationId}:${selectedDate}`
      : null,
    (signal) =>
      getSlots(
        look.professional.slug,
        service.id,
        locationId,
        startOfDay(timezone, day),
        startOfDay(timezone, addDays(day, 1)),
        { limit: PREVIEW_TIMES, signal },
      ),
    "Couldn’t load times.",
  );
  const openings =
    availability.status === "ready"
      ? availability.data
      : availability.status === "loading"
        ? (look.booking.upcomingSlots ?? []).filter(
            (slot) =>
              slot.serviceId === service.id &&
              slot.locationId === locationId &&
              Date.parse(slot.startsAt) >= now &&
              dayKey(localDay(timezone, Date.parse(slot.startsAt))) ===
                selectedDate,
          )
        : [];
  const slots = openings.slice(0, PREVIEW_TIMES);
  const chosen = slots.find((slot) => slot.startsAt === start);
  const dateLabel = (option: typeof day) =>
    formatDay(option, { weekday: "short", month: "short", day: "numeric" });
  const bookingDate = { locationId, date: selectedDate };
  const book = lookBookingHref(look.publicId, service.id, {
    ...bookingDate,
    startsAt: chosen?.startsAt,
  });

  return (
    <>
      <div className={styles.cardSchedule}>
        <div className={styles.cardDate}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
            <path d="M7.5 3.5v4m9-4v4m-13 2h17" />
          </svg>
          <select
            aria-label={`Booking date for ${look.title}`}
            value={selectedDate}
            onChange={(event) => {
              setDate(event.currentTarget.value);
              setStart(undefined);
              rail.current?.scrollTo({ left: 0 });
            }}
          >
            {days.map((option) => (
              <option key={dayKey(option)} value={dayKey(option)}>
                {dateLabel(option)}
              </option>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </div>
        <span className={styles.cardTimeZone}>{zoneName(timezone)}</span>
      </div>
      {otherServices && <p className={styles.cardTimeZone}>{service.name}</p>}
      {slots.length > 0 ? (
        <div
          ref={rail}
          className={styles.cardSlots}
          role="region"
          aria-label={`Available times for ${look.title}, ${dateLabel(day)}, ${zoneName(timezone)}`}
          tabIndex={0}
        >
          <ul>
            {slots.map((slot) => (
              <li key={slot.startsAt}>
                <button
                  type="button"
                  aria-pressed={chosen?.startsAt === slot.startsAt}
                  onClick={() => setStart(slot.startsAt)}
                >
                  <time dateTime={slot.startsAt}>
                    {formatTime(timezone, slot.startsAt)}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={styles.cardSlotStatus}>
          <p role="status">
            {availability.status === "loading"
              ? "Loading times…"
              : availability.status === "error"
                ? "Couldn’t load times."
                : "No times available on this date."}
          </p>
          {availability.status === "error" && (
            <button type="button" onClick={retry}>
              Try again
            </button>
          )}
        </div>
      )}
      <BookingActions
        title={look.title}
        book={otherServices && !chosen ? more : book}
        more={lookBookingHref(look.publicId, service.id, bookingDate)}
        signedIn={signedIn}
      />
    </>
  );
}

function BookingActions({
  title,
  book,
  more,
  signedIn,
}: {
  title: string;
  book: string;
  more: string;
  signedIn: boolean;
}) {
  return (
    <div className={styles.cardActions}>
      <ActionLink
        href={signedIn ? book : bookingSignInHref(book)}
        prefetch={false}
        className={styles.cardBook}
        aria-label={`Book ${title}`}
      >
        Book
      </ActionLink>
      <Link
        href={signedIn ? more : bookingSignInHref(more)}
        prefetch={false}
        className={styles.cardSeeMore}
        aria-label={`See more times for ${title}`}
      >
        See more
      </Link>
    </div>
  );
}
