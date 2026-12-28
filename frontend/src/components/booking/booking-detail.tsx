"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Loading } from "@/components/ui/loading";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { GlowFeedHeader } from "@/components/glowfeed/glowfeed-header";
import { LookPhoto } from "@/components/glowfeed/feed-media";

import {
  COMES_TO_YOU,
  BOOKING_ID,
  getBooking,
  isExpired,
  writtenReason,
  type BookingDetail as Detail,
} from "./booking-api";
import {
  BackLink,
  ClientTabs,
  ErrorBox,
  useNow,
  useRemote,
  WorldDots,
} from "./booking-shared";
import { formatInZone, formatTime } from "./booking-time";
import {
  CancelVisit,
  ClientOnly,
  Progress,
  rebookHref,
  StatusLine,
  withWhom,
  zoneOf,
} from "./my-bookings";
import styles from "./booking.module.css";

/**
 * One appointment, read from the server each time the page opens. Right after
 * a request (`?sent=1`) it opens as the "Request sent" screen.
 */
export function BookingDetailPage({ bookingId }: { bookingId: string }) {
  const sent = useSearchParams().get("sent") === "1";
  return (
    <ClientOnly continueTo="bookings">
      {() =>
        BOOKING_ID.test(bookingId) ? (
          <Loaded bookingId={bookingId} sent={sent} />
        ) : (
          <Missing />
        )
      }
    </ClientOnly>
  );
}

function Missing() {
  return (
    <main className={styles.unavailable}>
      <h1>We couldn’t find this booking</h1>
      <p>It may belong to another account, or the link may be incomplete.</p>
      <Link href="/bookings" className={styles.primary}>
        View my bookings
      </Link>
    </main>
  );
}

function Loaded({ bookingId, sent }: { bookingId: string; sent: boolean }) {
  const [state, retry] = useRemote(
    bookingId,
    (signal) => getBooking(bookingId, signal),
    "We couldn’t load this booking.",
  );
  const [updated, setUpdated] = useState<Detail>();

  if (state.status === "missing") return <Missing />;
  if (state.status === "error")
    return (
      <main className={styles.unavailable}>
        <ErrorBox message={state.message} retry={retry} />
      </main>
    );
  if (state.status === "loading")
    return (
      <main className={styles.unavailable}>
        <Loading label="Loading your booking…" />
      </main>
    );
  const booking = updated?.id === bookingId ? updated : state.data;
  return sent ? (
    <Sent booking={booking} />
  ) : (
    <Appointment booking={booking} onChange={setUpdated} />
  );
}

/** Screen 5: what the server recorded, in the words of its real status. */
function Sent({ booking }: { booking: Detail }) {
  const zone = zoneOf(booking);
  const who = booking.professional?.displayName ?? "The professional";
  const expired = isExpired(booking);
  const title =
    booking.status === "confirmed"
      ? "Appointment confirmed"
      : booking.status === "cancelled" || expired
        ? "Request closed"
        : "Request sent";
  return (
    <main className={styles.sent}>
      <WorldDots />
      <h1 className={styles.sentTitle}>{title}</h1>
      <p className={styles.sentDay}>
        {formatInZone(zone, booking.startsAt, { day: "numeric" })}
      </p>
      <p className={styles.sentWhen}>
        {formatInZone(zone, booking.startsAt, { weekday: "long" })},{" "}
        {formatTime(zone, booking.startsAt)}
      </p>
      <p className={styles.sentWhat}>
        {booking.service.name} with {who}
      </p>
      <p className={styles.sentNote}>
        {booking.status === "pending" && !expired && booking.pendingExpiresAt
          ? `${who} has until ${formatInZone(zone, booking.pendingExpiresAt, { weekday: "long", hour: "2-digit", minute: "2-digit" })} to confirm. Check your bookings for the answer.`
          : booking.status === "confirmed"
            ? `${who} confirmed your appointment.`
            : "This request is no longer active. Choose another time to book again."}
      </p>
      <div className={styles.sentActions}>
        <Link href="/bookings" className={styles.ink}>
          View my bookings
        </Link>
        <Link href="/glowfeed" className={styles.textLink}>
          Back to GlowFeed
        </Link>
      </div>
    </main>
  );
}

function Appointment({
  booking,
  onChange,
}: {
  booking: Detail;
  onChange: (booking: Detail) => void;
}) {
  const zone = zoneOf(booking);
  const again = rebookHref(booking);
  const now = useNow();
  const ended = Date.parse(booking.endsAt) <= now;
  const location = booking.location;
  return (
    <div className={styles.appPage}>
      <GlowFeedHeader />
      <main className={styles.detail}>
        <BackLink href="/bookings" label="Back to your bookings" />
        <p className={styles.detailWhen}>
          <span className={styles.leadDay}>
            {formatInZone(zone, booking.startsAt, { day: "numeric" })}
          </span>
          <span className={styles.leadTime}>
            {formatInZone(zone, booking.startsAt, { weekday: "long" })}
            <br />
            {formatInZone(zone, booking.startsAt, { month: "long" })}
            <br />
            {formatTime(zone, booking.startsAt)}–
            {formatTime(zone, booking.endsAt)}
          </span>
        </p>
        <h1 className={styles.detailTitle}>{booking.service.name}</h1>
        <p className={styles.leadWho}>{withWhom(booking)}</p>
        <StatusLine booking={booking} />
        <Progress booking={booking} />

        <dl className={styles.detailFacts}>
          <dt>Price</dt>
          <dd>
            {formatPrice(booking.service.priceMinor, booking.service.currency)}
          </dd>
          <dt>Duration</dt>
          <dd>{booking.service.durationMinutes} min</dd>
          {location?.label && (
            <>
              <dt>Where</dt>
              <dd>
                {[
                  location.label,
                  location.addressLine1,
                  location.city,
                  location.region,
                ]
                  .filter(Boolean)
                  .join(", ")}
                {booking.status === "pending" &&
                  !isExpired(booking) &&
                  location.label !== COMES_TO_YOU && (
                    <small className={styles.addressNote}>
                      The full address is shared once your visit is confirmed.
                    </small>
                  )}
              </dd>
            </>
          )}
          {booking.clientNote && (
            <>
              <dt>Your note</dt>
              <dd>{booking.clientNote}</dd>
            </>
          )}
          {booking.status === "cancelled" && writtenReason(booking) && (
            <>
              <dt>Reason</dt>
              <dd>{writtenReason(booking)}</dd>
            </>
          )}
        </dl>

        {booking.references.length > 0 && (
          <section aria-labelledby="refs-heading">
            <h2 id="refs-heading" className={styles.detailHeading}>
              What you showed {booking.professional?.displayName ?? "them"}
            </h2>
            <ul className={styles.detailRefs}>
              {booking.references.map((reference) => (
                <li key={reference.mediaId}>
                  <span className={styles.detailRef}>
                    <LookPhoto
                      image={{
                        id: reference.mediaId,
                        position: reference.position,
                        width: null,
                        height: null,
                        contentType: "",
                        accessUrl: reference.accessUrl,
                      }}
                      alt={
                        reference.lookTitle
                          ? `The Look ${reference.lookTitle}`
                          : "Your reference photo"
                      }
                      sizes="160px"
                      eager
                    />
                  </span>
                  <span>{reference.lookTitle ?? "Your photo"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={styles.detailActions}>
          <CancelVisit booking={booking} onCancelled={onChange} />
          {(ended || booking.status === "cancelled" || isExpired(booking)) &&
            again && (
              <Link href={again} className={styles.primary}>
                Book again
              </Link>
            )}
        </div>
      </main>
      <ClientTabs />
    </div>
  );
}
