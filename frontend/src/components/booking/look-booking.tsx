"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAccount } from "@/components/auth/auth-controls";
import {
  formatOpening,
  formatPrice,
  lookBookingHref,
  type PublicLook,
} from "@/components/glowfeed/feed-api";
import { bookingSignInHref } from "@/lib/return-path";

import type { BookingDetail, Professional } from "./booking-api";
import {
  LookBookingSteps,
  lookBookingService,
  openLookBooking,
} from "./booking-flow";
import { WorldDots, type Remote } from "./booking-shared";
import {
  differentZone,
  formatInZone,
  formatTime,
  zoneName,
} from "./booking-time";
import styles from "./booking.module.css";

function Icon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
const CLOCK = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4.5V12l3 2";
const CALENDAR =
  "M8 3v4m8-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z";

/**
 * Books a Look without leaving its page. The card shows the service, then the
 * times, the request and the answer, all in the same place.
 */
export function LookBooking({
  look,
  professional,
  onBooked,
}: {
  look: PublicLook;
  professional: readonly [Remote<Professional>, () => void];
  onBooked: () => void;
}) {
  const { account } = useAccount();
  const params = useSearchParams();
  const booking = lookBookingService(look, params);
  const [choice, setChoice] = useState<string>();
  const [sent, setSent] = useState<BookingDetail>();
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.location.hash !== "#book-this-look") return;
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: "start" });
  }, []);

  // Closing the steps, or sending the request, puts focus on what replaced
  // them; the steps look after their own headings.
  const view = booking ? "steps" : sent ? "sent" : "service";
  const lastView = useRef(view);
  useEffect(() => {
    if (lastView.current !== view && view !== "steps") {
      card.current
        ?.querySelector<HTMLElement>("[data-after-steps]")
        ?.focus({ preventScroll: true });
      card.current?.scrollIntoView({ block: "nearest" });
    }
    lastView.current = view;
  }, [view]);

  if (!look.services.length) return null;
  const service =
    booking ??
    look.services.find((item) => item.id === choice) ??
    look.services.find((item) => item.booking.eligible) ??
    look.services[0]!;
  const zone =
    professional[0].status === "ready"
      ? professional[0].data.timezone
      : undefined;
  const opening = service.booking.nextAvailableAt;

  return (
    <section
      ref={card}
      id="book-this-look"
      tabIndex={-1}
      className={styles.lookBooking}
      data-open={!!booking || undefined}
      aria-label="Book this Look"
    >
      {booking ? (
        <LookBookingSteps
          look={look}
          professional={professional}
          onSent={(created) => {
            setSent(created);
            onBooked();
          }}
        />
      ) : sent ? (
        <Sent
          booking={sent}
          zone={zone ?? sent.location?.timezone ?? "UTC"}
          who={look.professional.displayName}
          onDone={() => setSent(undefined)}
        />
      ) : (
        <>
          <h2 className={styles.lookBookingLabel}>Book this Look</h2>
          {look.services.length > 1 ? (
            <fieldset className={styles.lookServices}>
              <legend className="sr-only">Choose a service</legend>
              {look.services.map((item) => (
                <label
                  key={item.id}
                  data-selected={item.id === service.id || undefined}
                >
                  <input
                    type="radio"
                    name="look-service"
                    value={item.id}
                    checked={item.id === service.id}
                    onChange={() => setChoice(item.id)}
                  />
                  <span>{item.name}</span>
                  <strong>{formatPrice(item.priceMinor, item.currency)}</strong>
                </label>
              ))}
            </fieldset>
          ) : (
            <p className={styles.lookService}>
              <span>{service.name}</span>
              <strong>
                {formatPrice(service.priceMinor, service.currency)}
              </strong>
            </p>
          )}
          <ul className={styles.lookFacts}>
            <li>
              <Icon path={CLOCK} />
              {service.durationMinutes} min
            </li>
            {opening && (
              <li data-opening>
                <Icon path={CALENDAR} />
                {/* The professional's clock, like the times to choose from. */}
                {professional[0].status === "loading" ? (
                  "Next opening…"
                ) : (
                  <span>
                    Next opening{" "}
                    {zone
                      ? formatInZone(zone, opening, {
                          weekday: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : formatOpening(opening)}
                    {zone && differentZone(zone) && `, ${zoneName(zone)}`}
                  </span>
                )}
              </li>
            )}
          </ul>
          {service.booking.eligible ? (
            <>
              <p className={styles.lookBookingNote}>
                This Look will be attached to your appointment.
              </p>
              {account ? (
                <button
                  type="button"
                  className={styles.primary}
                  data-after-steps
                  onClick={() => openLookBooking(look, service.id)}
                >
                  Book this Look
                </button>
              ) : (
                <Link
                  href={bookingSignInHref(
                    lookBookingHref(look.publicId, service.id),
                  )}
                  className={styles.primary}
                  data-after-steps
                >
                  Book this Look
                </Link>
              )}
            </>
          ) : (
            <p className={styles.lookBookingNote}>
              {look.professional.displayName} isn’t taking bookings for this
              yet.
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** What the server recorded, in the words of its real status. */
function Sent({
  booking,
  zone,
  who,
  onDone,
}: {
  booking: BookingDetail;
  zone: string;
  who: string;
  onDone: () => void;
}) {
  const confirmed = booking.status === "confirmed";
  return (
    <div className={styles.lookSent}>
      <WorldDots />
      <h2 className={styles.stepTitle} tabIndex={-1} data-after-steps>
        {confirmed ? "Appointment confirmed" : "Request sent"}
      </h2>
      <p className={styles.lookSentWhen}>
        {formatInZone(zone, booking.startsAt, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
        , {formatTime(zone, booking.startsAt)}
      </p>
      <p className={styles.stepText}>
        {booking.service.name} with {who}
      </p>
      <p className={styles.stepText}>
        {confirmed
          ? `${who} confirmed your appointment.`
          : booking.pendingExpiresAt
            ? `${who} has until ${formatInZone(zone, booking.pendingExpiresAt, { weekday: "long", hour: "numeric", minute: "2-digit" })} to confirm. Check your bookings for the answer.`
            : "Check your bookings for the answer."}
      </p>
      <Link href={`/bookings/${booking.id}`} className={styles.outline}>
        View appointment
      </Link>
      <button type="button" className={styles.ghost} onClick={onDone}>
        Done
      </button>
    </div>
  );
}
