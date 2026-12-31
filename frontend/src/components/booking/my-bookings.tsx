"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Loading } from "@/components/ui/loading";
import { useAccount } from "@/components/auth/auth-controls";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { loadPage, recallPage } from "@/lib/page-cache";
import { errorMessage } from "@/lib/styleup-api";

import {
  cancelBooking,
  getBooking,
  isExpired,
  listBookings,
  statusLabel,
  type Booking,
  type BookingDetail,
} from "./booking-api";
import { ErrorBox, useNow } from "./booking-shared";
import { formatInZone, formatTime } from "./booking-time";
import styles from "./booking.module.css";

export const zoneOf = (booking: Booking) =>
  booking.location?.timezone ??
  Intl.DateTimeFormat().resolvedOptions().timeZone;

export function withWhom(booking: Booking) {
  return [booking.professional?.displayName, booking.location?.label]
    .filter(Boolean)
    .join(" · ");
}

/** Book the same service with the same professional again. */
export function rebookHref(booking: Booking) {
  return booking.professional
    ? `/book/${booking.professional.slug}?service=${booking.service.id}&step=time`
    : undefined;
}

/** Requested, confirmed, completed: where the appointment stands. */
export function Progress({ booking }: { booking: Booking }) {
  if (booking.status === "cancelled" || booking.status === "no_show")
    return null;
  if (isExpired(booking)) return null;
  const reached =
    booking.status === "completed" ? 3 : booking.status === "confirmed" ? 2 : 1;
  return (
    <ol className={styles.progress} aria-label="Progress">
      {["Requested", "Confirmed", "Completed"].map((name, i) => (
        <li key={name} data-done={i < reached || undefined}>
          {name}
          {i < reached && <span aria-hidden="true"> ✓</span>}
          {i < reached && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

export function StatusLine({ booking }: { booking: Booking }) {
  const expired = isExpired(booking);
  return (
    <p
      className={styles.status}
      data-status={expired ? "expired" : booking.status}
    >
      {statusLabel(booking)}
      {booking.status === "pending" && !expired && booking.pendingExpiresAt && (
        <span>
          {" "}
          · {booking.professional?.displayName ?? "The professional"} has until{" "}
          {formatInZone(zoneOf(booking), booking.pendingExpiresAt, {
            weekday: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          to confirm
        </span>
      )}
    </p>
  );
}

/** Cancels after a second, explicit confirmation. */
export function CancelVisit({
  booking,
  onCancelled,
}: {
  booking: Booking;
  onCancelled: (booking: BookingDetail) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const now = useNow();
  const cancellable =
    (booking.status === "pending" || booking.status === "confirmed") &&
    !isExpired(booking, now) &&
    Date.parse(booking.startsAt) > now;
  if (!cancellable) return null;

  async function cancel() {
    setPending(true);
    setError("");
    try {
      onCancelled(await cancelBooking(booking.id));
    } catch (cause) {
      setPending(false);
      setError(
        errorMessage(
          cause,
          "We couldn’t cancel this visit. It may have already started or changed. Refresh to see its status.",
        ),
      );
    }
  }

  return (
    <div className={styles.cancel}>
      {asking ? (
        <div role="group" aria-label="Cancel this visit?">
          <p>Cancel this visit? This can’t be undone.</p>
          <div className={styles.cancelChoices}>
            <button
              type="button"
              className={styles.outline}
              onClick={() => setAsking(false)}
              disabled={pending}
            >
              Keep it
            </button>
            <button
              type="button"
              className={styles.danger}
              onClick={cancel}
              disabled={pending}
            >
              {pending ? "Cancelling…" : "Cancel visit"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={styles.outline}
          onClick={() => setAsking(true)}
        >
          Cancel visit
        </button>
      )}
      {error && (
        <p className={styles.warning} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ReferencePhoto({
  detail,
  sizes,
}: {
  detail: BookingDetail;
  sizes: string;
}) {
  const first = detail.references[0];
  if (!first) return null;
  return (
    <LookPhoto
      image={{
        id: first.mediaId,
        position: first.position,
        width: null,
        height: null,
        contentType: "",
        accessUrl: first.accessUrl,
      }}
      alt={
        first.lookTitle
          ? `Reference: ${first.lookTitle}`
          : "Your reference photo"
      }
      sizes={sizes}
      eager
    />
  );
}

/** Signed-in clients only; others are told what to do instead. */
export function ClientOnly({
  continueTo,
  children,
}: {
  continueTo: string;
  children: () => React.ReactNode;
}) {
  const { account, error, retry } = useAccount();
  if (error)
    return (
      <main className={styles.bookings}>
        <ErrorBox message={error} retry={retry} />
      </main>
    );
  if (account === undefined)
    return (
      <main className={styles.bookings}>
        <Loading label="Loading your bookings…" />
      </main>
    );
  if (account === null)
    return (
      <main className={styles.unavailable}>
        <h1>Sign in to see your bookings</h1>
        <p>Your appointments are private to your account.</p>
        <Link href={`/login?continue=${continueTo}`} className={styles.primary}>
          Sign in
        </Link>
      </main>
    );
  if (account.role !== "CLIENT")
    return (
      <main className={styles.unavailable}>
        <h1>Bookings live in client accounts</h1>
        <p>This page lists appointments a client has requested.</p>
        <Link href="/glowid" className={styles.primary}>
          Your account
        </Link>
      </main>
    );
  return <>{children()}</>;
}

type View = "upcoming" | "past";
type ListState = {
  items: Booking[];
  cancelled: Booking[];
  cursor: string | null;
  status: "loading" | "idle" | "more" | "error";
  error: string;
};

/** The first page of a view; upcoming also names visits cancelled ahead. */
async function loadBookings(view: View) {
  const [first, cancelled] = await Promise.all([
    listBookings({ view, limit: "20" }),
    view === "upcoming"
      ? listBookings({
          view: "all",
          status: "cancelled",
          from: new Date().toISOString(),
          limit: "10",
        })
      : undefined,
  ]);
  return {
    items: first.data,
    cancelled: cancelled?.data ?? [],
    cursor: first.meta.nextCursor,
  };
}
type FirstPage = Awaited<ReturnType<typeof loadBookings>>;
const pageKey = (view: View) => `bookings:${view}`;

/** "Your chair time": the client's upcoming and past appointments. */
export function MyBookings() {
  return (
    <MemberPage
      className={`${styles.appPage} ${styles.bookingsPage}`}
      guestHeader
    >
      <ClientOnly continueTo="bookings">{() => <BookingList />}</ClientOnly>
    </MemberPage>
  );
}

function BookingList() {
  const params = useSearchParams();
  const view: View = params.get("view") === "past" ? "past" : "upcoming";
  // The first page belongs to a view and a version; a mismatch reads as loading.
  const [version, setVersion] = useState(0);
  const key = `${view}:${version}`;
  const [state, setState] = useState<ListState & { key: string }>({
    key: "",
    items: [],
    cancelled: [],
    cursor: null,
    status: "loading",
    error: "",
  });
  // The key counts too: after a change here it asks for the emptied copy again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kept = useMemo(() => recallPage<FirstPage>(pageKey(view)), [key]);
  const [featured, setFeatured] = useState<BookingDetail>();
  const token = useRef(0);

  const fetchPage = useCallback(
    (cursor?: string) => {
      const id = ++token.current;
      const page: Promise<FirstPage> = cursor
        ? listBookings({ view, limit: "20", cursor }).then((next) => ({
            items: next.data,
            cancelled: [],
            cursor: next.meta.nextCursor,
          }))
        : loadPage(pageKey(view), () => loadBookings(view));
      page.then(
        (next) => {
          if (token.current !== id) return;
          setState((current) => ({
            key,
            items: cursor ? [...current.items, ...next.items] : next.items,
            cancelled: cursor ? current.cancelled : next.cancelled,
            cursor: next.cursor,
            status: "idle",
            error: "",
          }));
          // The other tab loads behind the open one, so switching doesn't wait.
          const other: View = view === "past" ? "upcoming" : "past";
          if (!cursor && !recallPage(pageKey(other)))
            loadPage(pageKey(other), () => loadBookings(other)).catch(
              () => undefined,
            );
        },
        (cause) => {
          if (token.current !== id) return;
          // A failed refresh doesn't take away a list that already works.
          if (!cursor && recallPage(pageKey(view))) return;
          setState((current) => ({
            ...(cursor ? current : { items: [], cancelled: [], cursor: null }),
            key,
            status: "error",
            error: errorMessage(cause, "We couldn’t load your bookings."),
          }));
        },
      );
    },
    [key, view],
  );

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  const reload = () => setVersion((n) => n + 1);
  const more = (cursor: string) => {
    setState((current) => ({ ...current, status: "more", error: "" }));
    fetchPage(cursor);
  };
  const current: ListState =
    state.key === key
      ? state
      : {
          items: kept?.items ?? [],
          cancelled: kept?.cancelled ?? [],
          cursor: null,
          status: kept ? "idle" : "loading",
          error: "",
        };

  const lead = view === "upcoming" ? current.items[0] : undefined;
  useEffect(() => {
    if (!lead) return;
    const controller = new AbortController();
    getBooking(lead.id, controller.signal).then(
      (detail) => !controller.signal.aborted && setFeatured(detail),
      () => undefined,
    );
    return () => controller.abort();
  }, [lead]);
  const leadDetail = featured?.id === lead?.id ? featured : undefined;
  const rest = view === "upcoming" ? current.items.slice(1) : current.items;

  return (
    <main className={styles.bookings}>
      <h1 className={styles.bookingsTitle}>
        Your chair
        <br />
        time
      </h1>
      <div className={styles.viewTabs} role="tablist" aria-label="Bookings">
        {(["upcoming", "past"] as const).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={view === name}
            className={styles.viewTab}
            onClick={() =>
              // Only the address changes; the screen is already here.
              window.history.replaceState(
                null,
                "",
                name === "past" ? "/bookings?view=past" : "/bookings",
              )
            }
          >
            {name === "upcoming" ? "Upcoming" : "Past"}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        aria-label={view === "upcoming" ? "Upcoming" : "Past"}
      >
        {current.status === "loading" ? (
          <Loading label="Loading your bookings…" />
        ) : current.status === "error" && !current.items.length ? (
          <ErrorBox message={current.error} retry={reload} />
        ) : (
          <>
            {lead && (
              <article className={styles.lead}>
                <Link href={`/bookings/${lead.id}`} className={styles.leadLink}>
                  <span className={styles.leadWhen}>
                    <span className={styles.leadDay}>
                      {formatInZone(zoneOf(lead), lead.startsAt, {
                        day: "numeric",
                      })}
                    </span>
                    <span className={styles.leadTime}>
                      {formatInZone(zoneOf(lead), lead.startsAt, {
                        weekday: "long",
                      })}
                      <br />
                      {formatTime(zoneOf(lead), lead.startsAt)}
                    </span>
                  </span>
                  <span className={styles.leadPhoto}>
                    {leadDetail && (
                      <ReferencePhoto
                        detail={leadDetail}
                        sizes="(min-width: 960px) 360px, 60vw"
                      />
                    )}
                  </span>
                  <span className={styles.leadService}>
                    {lead.service.name}
                  </span>
                  <span className={styles.leadWho}>{withWhom(lead)}</span>
                </Link>
                <StatusLine booking={lead} />
                <Progress booking={lead} />
                <div className={styles.leadActions}>
                  <Link
                    href={`/bookings/${lead.id}`}
                    className={styles.primary}
                  >
                    View details
                  </Link>
                  <CancelVisit booking={lead} onCancelled={reload} />
                </div>
              </article>
            )}

            {rest.length > 0 && (
              <ul className={styles.rows}>
                {rest.map((booking) => (
                  <BookingRow
                    key={booking.id}
                    booking={booking}
                    past={view === "past"}
                  />
                ))}
              </ul>
            )}

            {!current.items.length && (
              <div className={styles.emptyBlock}>
                <p>
                  {view === "upcoming"
                    ? "No upcoming appointments. Find a Look you love and book it."
                    : "No past appointments yet."}
                </p>
                <Link href="/glowfeed" className={styles.outline}>
                  Open GlowFeed
                </Link>
              </div>
            )}

            {current.cursor && (
              <button
                type="button"
                className={styles.outline}
                disabled={current.status === "more"}
                onClick={() => more(current.cursor!)}
              >
                {current.status === "more" ? "Loading…" : "Show more"}
              </button>
            )}
            {current.status === "error" && current.items.length > 0 && (
              <ErrorBox
                message={current.error}
                retry={() => (current.cursor ? more(current.cursor) : reload())}
              />
            )}

            {view === "upcoming" && current.cancelled.length > 0 && (
              <section
                className={styles.cancelledGroup}
                aria-labelledby="cancelled-heading"
              >
                <h2 id="cancelled-heading">Cancelled</h2>
                <ul className={styles.rows}>
                  {current.cancelled.map((booking) => (
                    <BookingRow key={booking.id} booking={booking} past />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function BookingRow({ booking, past }: { booking: Booking; past: boolean }) {
  const zone = zoneOf(booking);
  const again = past ? rebookHref(booking) : undefined;
  return (
    <li className={styles.row}>
      <Link href={`/bookings/${booking.id}`} className={styles.rowLink}>
        <span className={styles.rowDate}>
          <strong>
            {formatInZone(zone, booking.startsAt, { day: "numeric" })}
          </strong>
          {formatInZone(zone, booking.startsAt, { month: "short" })}
        </span>
        <span className={styles.rowMain}>
          <span className={styles.rowService}>{booking.service.name}</span>
          <span className={styles.rowMeta}>
            {formatInZone(zone, booking.startsAt, { weekday: "short" })}{" "}
            {formatTime(zone, booking.startsAt)} · {withWhom(booking)}
          </span>
          <span
            className={styles.rowStatus}
            data-status={isExpired(booking) ? "expired" : booking.status}
          >
            {statusLabel(booking)} ·{" "}
            {formatPrice(booking.service.priceMinor, booking.service.currency)}
          </span>
        </span>
      </Link>
      {again && (
        <Link href={again} className={styles.rowAgain}>
          Book again
        </Link>
      )}
    </li>
  );
}
