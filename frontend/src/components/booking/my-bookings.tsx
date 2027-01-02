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
import {
  NoVisits,
  ViewTabs,
  VisitCard,
  VisitList,
  VisitRow,
} from "./visit-list";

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

const VIEWS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
] as const;
type View = (typeof VIEWS)[number]["key"];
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

/** The client's upcoming and past appointments. */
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
      <h1 className={styles.bookingsTitle}>Bookings</h1>
      <ViewTabs
        label="Show"
        panel="bookings"
        views={VIEWS}
        current={view}
        onSelect={(next) =>
          // Only the address changes; the screen is already here.
          window.history.replaceState(
            null,
            "",
            next === "past" ? "/bookings?view=past" : "/bookings",
          )
        }
      />

      <div id="bookings" role="tabpanel" aria-labelledby={`bookings-${view}`}>
        {current.status === "loading" ? (
          <Loading label="Loading your bookings…" />
        ) : current.status === "error" && !current.items.length ? (
          <ErrorBox message={current.error} retry={reload} />
        ) : (
          <>
            {lead && (
              <VisitCard id="next-visit" title="Your next visit">
                <NextVisit
                  booking={lead}
                  detail={leadDetail}
                  onCancelled={reload}
                />
              </VisitCard>
            )}

            {rest.length > 0 && (
              <VisitList
                id="visits"
                title={view === "upcoming" ? "After that" : undefined}
                label="Past bookings"
              >
                {rest.map((booking) => (
                  <BookingRow
                    key={booking.id}
                    booking={booking}
                    past={view === "past"}
                  />
                ))}
              </VisitList>
            )}

            {!current.items.length && (
              <NoVisits
                title={
                  view === "upcoming"
                    ? "Nothing booked yet"
                    : "No past bookings"
                }
                action={
                  <Link href="/glowfeed" className={styles.outline}>
                    Open GlowFeed
                  </Link>
                }
              >
                {view === "upcoming"
                  ? "Find a Look you love and book it."
                  : "Your visits will appear here afterwards."}
              </NoVisits>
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
              <VisitList id="cancelled" title="Cancelled">
                {current.cancelled.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} past />
                ))}
              </VisitList>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/** The first visit ahead, with its photo, progress and what can be done. */
function NextVisit({
  booking,
  detail,
  onCancelled,
}: {
  booking: Booking;
  /** Loads after the list; until then the photo keeps its place. */
  detail?: BookingDetail;
  onCancelled: () => void;
}) {
  const zone = zoneOf(booking);
  const href = `/bookings/${booking.id}`;
  return (
    <article className={styles.lead}>
      <p className={styles.leadWhen}>
        <span className={styles.leadDay}>
          {formatInZone(zone, booking.startsAt, { day: "numeric" })}
        </span>
        <span className={styles.leadTime}>
          {formatInZone(zone, booking.startsAt, { month: "long" })}
          <br />
          {formatInZone(zone, booking.startsAt, { weekday: "long" })}
          <br />
          {formatTime(zone, booking.startsAt)}
        </span>
      </p>
      {(!detail || detail.references.length > 0) && (
        <Link
          href={href}
          className={styles.leadPhoto}
          tabIndex={-1}
          aria-hidden="true"
        >
          {detail && (
            <ReferencePhoto
              detail={detail}
              sizes="(min-width: 960px) 240px, 60vw"
            />
          )}
        </Link>
      )}
      <div className={styles.leadBody}>
        <h3 className={styles.leadService}>{booking.service.name}</h3>
        <p className={styles.leadWho}>{withWhom(booking)}</p>
        <StatusLine booking={booking} />
        <Progress booking={booking} />
        <div className={styles.leadActions}>
          <Link href={href} className={styles.primary}>
            View details
          </Link>
          <CancelVisit booking={booking} onCancelled={onCancelled} />
        </div>
      </div>
    </article>
  );
}

function BookingRow({ booking, past }: { booking: Booking; past: boolean }) {
  const again = past ? rebookHref(booking) : undefined;
  return (
    <VisitRow
      href={`/bookings/${booking.id}`}
      zone={zoneOf(booking)}
      startsAt={booking.startsAt}
      endsAt={booking.endsAt}
      service={booking.service.name}
      person={booking.professional?.displayName}
      details={[
        booking.location?.label,
        formatPrice(booking.service.priceMinor, booking.service.currency),
      ]
        .filter(Boolean)
        .join(" · ")}
      status={{
        key: isExpired(booking) ? "expired" : booking.status,
        label: statusLabel(booking),
      }}
    >
      {again && (
        <Link href={again} className={styles.outline}>
          Book again
        </Link>
      )}
    </VisitRow>
  );
}
