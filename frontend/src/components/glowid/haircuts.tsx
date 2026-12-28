"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import {
  getBooking,
  type Booking,
  type BookingDetail,
} from "@/components/booking/booking-api";
import { ClientTabs, useRemote } from "@/components/booking/booking-shared";
import { formatInZone } from "@/components/booking/booking-time";
import {
  ReferencePhoto,
  withWhom,
  zoneOf,
} from "@/components/booking/my-bookings";
import {
  ErrorNote,
  StudioGate,
  StudioScreen,
} from "@/components/studio/studio-shell";
import studio from "@/components/studio/studio.module.css";

import { getHaircuts } from "./client-api";
import styles from "./glowid.module.css";

/** The signed-in client's completed cuts, in pictures. */
export function HaircutsPage() {
  return (
    <StudioGate role="CLIENT">
      {() => (
        <>
          <StudioScreen title="Haircut history">
            <Haircuts />
          </StudioScreen>
          <ClientTabs />
        </>
      )}
    </StudioGate>
  );
}

/** Completed cuts, newest first. Also opens inside the GlowID page. */
export function Haircuts() {
  const [first, retry] = useRemote(
    "haircuts",
    (signal) => getHaircuts(undefined, signal),
    "We couldn’t load your haircut history.",
    "haircuts",
  );
  const [more, setMore] = useState<{
    items: Booking[];
    cursor: string | null;
  }>();
  const task = useSubmit(true);
  const ready = first.status === "ready" ? first.data : undefined;
  const items = [...(ready?.data ?? []), ...(more?.items ?? [])];
  const cursor = more ? more.cursor : ready?.meta.nextCursor;

  return (
    <>
      {items.length > 0 && (
        <p className={studio.lede}>
          Each picture is the reference you sent for that visit.
        </p>
      )}
      {first.status === "loading" ? (
        <Loading label="Loading your haircuts…" />
      ) : !ready ? (
        <ErrorNote
          message={
            first.status === "error"
              ? first.message
              : "We couldn’t find your history."
          }
          retry={retry}
        />
      ) : items.length ? (
        <ul className={styles.cuts}>
          {items.map((booking) => (
            <Haircut key={booking.id} booking={booking} />
          ))}
        </ul>
      ) : (
        <div className={studio.empty}>
          <p>Your haircuts appear here after each completed appointment.</p>
          <Link href="/glowfeed" className={studio.outline}>
            Find a Look
          </Link>
        </div>
      )}
      {cursor && (
        <button
          type="button"
          className={studio.outline}
          disabled={task.pending}
          onClick={() =>
            void task.run(async () => {
              const page = await getHaircuts(cursor);
              setMore({
                items: [...(more?.items ?? []), ...page.data],
                cursor: page.meta.nextCursor,
              });
            }, "We couldn’t load more. Try again.")
          }
        >
          {task.pending ? "Loading…" : "Show more"}
        </button>
      )}
      {task.error && <ErrorNote message={task.error} />}
    </>
  );
}

function Haircut({ booking }: { booking: Booking }) {
  const [detail, setDetail] = useState<BookingDetail | null>();
  useEffect(() => {
    const controller = new AbortController();
    getBooking(booking.id, controller.signal).then(
      (value) => !controller.signal.aborted && setDetail(value),
      () => !controller.signal.aborted && setDetail(null),
    );
    return () => controller.abort();
  }, [booking.id]);

  return (
    <li>
      <Link href={`/bookings/${booking.id}`} className={styles.cut}>
        <span className={styles.cutPhoto}>
          {detail?.references.length ? (
            <ReferencePhoto
              detail={detail}
              sizes="(min-width: 768px) 220px, 45vw"
            />
          ) : (
            detail !== undefined && (
              <span className={styles.cutEmpty}>
                {detail ? "No reference photo" : "Photo unavailable"}
              </span>
            )
          )}
        </span>
        <strong>{booking.service.name}</strong>
        <span>{withWhom(booking)}</span>
        <span>
          {formatInZone(zoneOf(booking), booking.startsAt, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </span>
      </Link>
    </li>
  );
}
