"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Loading } from "@/components/ui/loading";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";

import {
  COMES_TO_YOU,
  BOOKING_ID,
  getBooking,
  isExpired,
  statusLabel,
  writtenReason,
  type BookingDetail as Detail,
} from "./booking-api";
import {
  BackLink,
  ErrorBox,
  useNow,
  useRemote,
  WorldDots,
} from "./booking-shared";
import { durationLabel, formatInZone, formatTime } from "./booking-time";
import {
  CancelVisit,
  ClientOnly,
  Progress,
  rebookHref,
  zoneOf,
} from "./my-bookings";
import { VisitDetail, VisitPhotos } from "./visit-detail";
import { StatusPill } from "./visit-list";
import styles from "./booking.module.css";

/**
 * One appointment, read from the server each time the page opens. Right after
 * a request (`?sent=1`) it opens as the "Request sent" screen.
 */
export function BookingDetailPage({ bookingId }: { bookingId: string }) {
  const sent = useSearchParams().get("sent") === "1";
  return (
    <MemberPage className={styles.appPage} guestHeader>
      <ClientOnly continueTo="bookings">
        {() =>
          BOOKING_ID.test(bookingId) ? (
            <Loaded bookingId={bookingId} sent={sent} />
          ) : (
            <Missing />
          )
        }
      </ClientOnly>
    </MemberPage>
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
  const expired = isExpired(booking, now);
  const waiting = booking.status === "pending" && !expired;
  const location = booking.location;
  const who = booking.professional?.displayName;
  const actions = (
    <>
      <CancelVisit booking={booking} onCancelled={onChange} />
      {(ended || booking.status === "cancelled" || expired) && again && (
        <Link href={again} className={styles.primary}>
          Book again
        </Link>
      )}
    </>
  );
  return (
    <main className={styles.detail}>
      <BackLink
        href={ended ? "/bookings?view=past" : "/bookings"}
        label="Back to your bookings"
      />
      <div className={styles.detailHead}>
        <h1 className={styles.bookingsTitle}>{booking.service.name}</h1>
        <div className={styles.detailActions}>{actions}</div>
      </div>
      <p className={styles.detailWho}>
        <span>{who}</span>
        <StatusPill
          status={{
            key: expired ? "expired" : booking.status,
            label: statusLabel(booking, now),
          }}
        />
      </p>

      <VisitDetail
        zone={zone}
        startsAt={booking.startsAt}
        endsAt={booking.endsAt}
        progress={<Progress booking={booking} />}
        facts={[
          [
            "Reply by",
            waiting &&
              booking.pendingExpiresAt &&
              `${who ?? "The professional"} has until ${formatInZone(
                zone,
                booking.pendingExpiresAt,
                { weekday: "long", hour: "2-digit", minute: "2-digit" },
              )} to confirm.`,
          ],
          [
            "Where",
            location?.label && (
              <>
                {[
                  location.label,
                  location.addressLine1,
                  location.city,
                  location.region,
                ]
                  .filter(Boolean)
                  .join(", ")}
                {waiting && location.label !== COMES_TO_YOU && (
                  <small className={styles.addressNote}>
                    The full address is shared once your visit is confirmed.
                  </small>
                )}
              </>
            ),
          ],
          [
            "Price",
            formatPrice(booking.service.priceMinor, booking.service.currency),
          ],
          ["Length", durationLabel(booking.service.durationMinutes)],
          ["Your note", booking.clientNote],
          ["Reason", booking.status === "cancelled" && writtenReason(booking)],
        ]}
        actions={<div className={styles.detailActions}>{actions}</div>}
        photos={
          <VisitPhotos
            title="What you asked for"
            references={booking.references}
            describe={({ lookTitle }) =>
              lookTitle
                ? { alt: `The Look ${lookTitle}`, caption: lookTitle }
                : { alt: "Your reference photo", caption: "Your photo" }
            }
          />
        }
      />
    </main>
  );
}
