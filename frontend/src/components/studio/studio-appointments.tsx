"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Loading } from "@/components/ui/loading";
import {
  cancelledBy,
  changeBooking,
  COMES_TO_YOU,
  getBooking,
  isExpired,
  listBookings,
  writtenReason,
  type Booking,
  type BookingAction,
  type BookingDetail,
} from "@/components/booking/booking-api";
import { useRemote } from "@/components/booking/booking-shared";
import {
  formatInZone,
  formatTime,
  zoneName,
} from "@/components/booking/booking-time";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { loadPage, recallPage } from "@/lib/page-cache";
import { errorMessage, RequestError } from "@/lib/styleup-api";

import { getStudio } from "./studio-api";
import { ErrorNote, StudioScreen } from "./studio-shell";
import styles from "./studio.module.css";

const VIEWS = [
  { key: "requests", label: "Requests" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
] as const;
type View = (typeof VIEWS)[number]["key"];

/** The visit's own time zone: its location's, else the studio's. */
function zoneFor(booking: Booking, fallback: string) {
  return booking.location?.timezone ?? fallback;
}

const ended = (booking: Booking, now: number) =>
  Date.parse(booking.endsAt) <= now;
const started = (booking: Booking, now: number) =>
  Date.parse(booking.startsAt) <= now;

/** What the professional can do with this booking now; the server has the final say. */
function actionsFor(booking: Booking, now: number): BookingAction[] {
  if (booking.status === "pending")
    return isExpired(booking, now) || started(booking, now)
      ? []
      : ["confirm", "cancel"];
  if (booking.status === "confirmed") {
    if (ended(booking, now)) return ["complete", "no-show"];
    return started(booking, now) ? [] : ["cancel"];
  }
  return [];
}

/** The status as the professional reads it. */
function proStatus(booking: Booking, now: number, detail?: BookingDetail) {
  if (isExpired(booking, now) || cancelledBy(booking) === "expiry")
    return { key: "expired", label: "Expired" };
  switch (booking.status) {
    case "pending":
      return { key: "pending", label: "Waiting for you" };
    case "confirmed":
      return ended(booking, now)
        ? { key: "mark", label: "Did it happen?" }
        : { key: "confirmed", label: "Confirmed" };
    case "completed":
      return { key: "completed", label: "Completed" };
    case "no_show":
      return { key: "no_show", label: "No-show" };
    case "cancelled": {
      const who = cancelledBy(booking);
      if (who === "client")
        return { key: "cancelled", label: "Cancelled by the client" };
      const wasConfirmed = detail?.history.some(
        (step) => step.toStatus === "confirmed",
      );
      return {
        key: "cancelled",
        label:
          who === "professional" && detail && !wasConfirmed
            ? "Declined"
            : who === "professional"
              ? "Cancelled by you"
              : "Cancelled",
      };
    }
  }
}

function clientName(booking: Booking) {
  return booking.client?.displayName ?? "Your client";
}

/** A visit at the client's address reads from the professional's side here. */
function placeName(label: string) {
  return label === COMES_TO_YOU ? "At your client’s place" : label;
}

function where(booking: Booking) {
  const location = booking.location;
  if (!location?.label) return null;
  return [
    placeName(location.label),
    location.addressLine1,
    location.addressLine2,
    location.city,
    location.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
}

function when(zone: string, booking: Booking) {
  return `${formatInZone(zone, booking.startsAt, {
    weekday: "short",
    day: "numeric",
    month: "short",
  })}, ${formatTime(zone, booking.startsAt)}–${formatTime(zone, booking.endsAt)}`;
}

function replyBy(zone: string, booking: Booking) {
  return booking.pendingExpiresAt
    ? formatInZone(zone, booking.pendingExpiresAt, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
}

// ------------------------------------------------------------ Actions

const COPY: Record<
  BookingAction,
  {
    button: string;
    title: string;
    confirm: string;
    pending: string;
    done: string;
    keep: string;
  }
> = {
  confirm: {
    button: "Confirm",
    title: "Confirm this appointment?",
    confirm: "Confirm appointment",
    pending: "Confirming…",
    done: "Appointment confirmed. Your client can see it now.",
    keep: "Not yet",
  },
  cancel: {
    button: "Decline",
    title: "Decline this request?",
    confirm: "Decline request",
    pending: "Declining…",
    done: "Request declined. The time is open again.",
    keep: "Keep request",
  },
  complete: {
    button: "Mark completed",
    title: "Mark this visit as completed?",
    confirm: "Mark completed",
    pending: "Saving…",
    done: "Visit marked as completed.",
    keep: "Go back",
  },
  "no-show": {
    button: "Mark no-show",
    title: "Mark this client as a no-show?",
    confirm: "Mark no-show",
    pending: "Saving…",
    done: "Visit marked as a no-show.",
    keep: "Go back",
  },
};

const CANCEL_CONFIRMED = {
  button: "Cancel appointment",
  title: "Cancel this appointment?",
  confirm: "Cancel appointment",
  pending: "Cancelling…",
  done: "Appointment cancelled. The time is open again.",
  keep: "Keep appointment",
};

function copyFor(booking: Booking, action: BookingAction) {
  return action === "cancel" && booking.status === "confirmed"
    ? CANCEL_CONFIRMED
    : COPY[action];
}

/**
 * One status change behind a confirmation dialog. A second tap while the first
 * is in flight does nothing, and a refusal reloads the booking to show what it
 * is now.
 */
function useBookingAction(
  onChanged: (booking: BookingDetail, message: string) => void,
) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const run = useCallback(
    async (booking: Booking, action: BookingAction, reason?: string) => {
      if (busy.current) return false;
      busy.current = true;
      setPending(true);
      setError("");
      try {
        const next = await changeBooking(booking.id, action, {
          reason,
          expectedStatus:
            booking.status === "pending" || booking.status === "confirmed"
              ? booking.status
              : undefined,
        });
        onChanged(next, copyFor(booking, action).done);
        return true;
      } catch (cause) {
        if (cause instanceof RequestError && cause.status === 409) {
          // Someone or something got there first: show the booking as it is.
          const current = await getBooking(booking.id).catch(() => null);
          if (current) {
            onChanged(
              current,
              "This appointment changed before your action reached it. Here’s where it stands now.",
            );
            return true;
          }
        }
        setError(
          errorMessage(
            cause,
            "We couldn’t save that change. Check your connection and try again.",
          ),
        );
        return false;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [onChanged],
  );
  return { run, pending, error, clearError: () => setError("") };
}

/** A native modal dialog: focus moves in, Escape closes, focus returns after. */
function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  keepLabel,
  pendingLabel,
  pending,
  error,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  keepLabel: string;
  pendingLabel: string;
  pending: boolean;
  error: string;
  danger: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <h2 id={titleId} className={styles.dialogTitle}>
        {title}
      </h2>
      {children}
      {error && (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.dialogActions}>
        <button
          type="button"
          className={styles.outline}
          onClick={onClose}
          disabled={pending}
        >
          {keepLabel}
        </button>
        <button
          type="button"
          className={danger ? styles.danger : styles.primary}
          onClick={onConfirm}
          disabled={pending}
          aria-busy={pending || undefined}
        >
          {pending ? pendingLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

/** The action buttons for one booking, each behind its dialog. */
function BookingActions({
  booking,
  zone,
  now,
  onChanged,
  compact = false,
}: {
  booking: Booking;
  zone: string;
  now: number;
  onChanged: (booking: BookingDetail, message: string) => void;
  compact?: boolean;
}) {
  const [asking, setAsking] = useState<BookingAction | null>(null);
  const [reason, setReason] = useState("");
  const action = useBookingAction(onChanged);
  const reasonId = useId();
  const actions = actionsFor(booking, now);
  if (!actions.length) {
    if (booking.status === "confirmed" && started(booking, now))
      return (
        <p className={styles.note}>
          You can mark this visit once it ends at{" "}
          {formatTime(zone, booking.endsAt)}.
        </p>
      );
    return null;
  }

  const close = () => {
    setAsking(null);
    setReason("");
    action.clearError();
  };
  const copy = asking ? copyFor(booking, asking) : null;
  const primary = actions[0]!;

  return (
    <>
      <div className={compact ? styles.apptActions : styles.detailActions}>
        {[...actions].reverse().map((name) => (
          <button
            key={name}
            type="button"
            className={
              name === primary && name !== "cancel"
                ? styles.primary
                : styles.outline
            }
            onClick={() => setAsking(name)}
            aria-label={
              compact
                ? `${copyFor(booking, name).button}: ${booking.service.name} with ${clientName(booking)}`
                : undefined
            }
          >
            {copyFor(booking, name).button}
          </button>
        ))}
      </div>
      <ConfirmDialog
        open={!!asking}
        title={copy?.title ?? ""}
        confirmLabel={copy?.confirm ?? ""}
        keepLabel={copy?.keep ?? ""}
        pendingLabel={copy?.pending ?? ""}
        pending={action.pending}
        error={action.error}
        danger={asking === "cancel" || asking === "no-show"}
        onClose={close}
        onConfirm={() => {
          if (!asking) return;
          void action.run(booking, asking, reason).then((done) => {
            if (done) close();
          });
        }}
      >
        <p className={styles.dialogText}>
          {booking.service.name} with {clientName(booking)},{" "}
          {when(zone, booking)}.
        </p>
        {asking === "cancel" && (
          <div className={styles.field}>
            <label htmlFor={reasonId}>Message to the client (optional)</label>
            <textarea
              id={reasonId}
              value={reason}
              maxLength={500}
              rows={3}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
            <p className={styles.fieldHint}>
              {clientName(booking)} sees this with the cancellation.
            </p>
          </div>
        )}
        {asking === "confirm" && (
          <p className={styles.dialogText}>
            The time is held for this client once you confirm.
          </p>
        )}
        {asking === "no-show" && (
          <p className={styles.dialogText}>
            Use this only if the client didn’t come.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}

// ------------------------------------------------------------ List

type Page = { items: Booking[]; cursor: string | null };
type Lists = {
  zone: string;
  primary: Page;
  /** Past view: visits that ended but are not marked yet. Upcoming: none. */
  extra: Booking[];
};

const pageKey = (view: View) => `appointments:${view}`;

async function loadView(view: View, signal?: AbortSignal): Promise<Lists> {
  const now = new Date().toISOString();
  if (view !== "past") {
    // Pending requests are few and short-lived, so one larger page holds them.
    const query =
      view === "requests"
        ? { view: "upcoming", status: "pending", limit: "50" }
        : { view: "upcoming", status: "confirmed", limit: "20" };
    const [studio, page] = await Promise.all([
      getStudio(signal),
      listBookings(query, signal),
    ]);
    return {
      zone: studio.timezone,
      primary: { items: page.data, cursor: page.meta.nextCursor },
      extra: [],
    };
  }
  const [studio, toMark, past, cancelledAhead] = await Promise.all([
    getStudio(signal),
    listBookings({ view: "past", status: "confirmed", limit: "50" }, signal),
    listBookings({ view: "past", limit: "20" }, signal),
    listBookings(
      { view: "all", status: "cancelled", from: now, limit: "20" },
      signal,
    ),
  ]);
  return {
    zone: studio.timezone,
    primary: {
      // Unmarked visits are listed on their own, above the history.
      items: [
        ...cancelledAhead.data,
        ...past.data.filter((booking) => booking.status !== "confirmed"),
      ],
      cursor: past.meta.nextCursor,
    },
    extra: toMark.data,
  };
}

/** The professional's appointments: requests to answer, visits ahead, history. */
export function StudioAppointments() {
  const params = useSearchParams();
  const raw = params.get("view");
  const view: View = raw === "upcoming" || raw === "past" ? raw : "requests";
  const [version, setVersion] = useState(0);
  const [state, retry] = useRemote(
    `${view}:${version}`,
    (signal) => loadView(view, signal),
    "We couldn’t load your appointments.",
    pageKey(view),
  );
  // The other tabs load behind the open one, so switching doesn't wait.
  const lists = state.status === "ready" ? state.data : undefined;
  useEffect(() => {
    if (!lists) return;
    for (const { key: other } of VIEWS)
      if (other !== view && !recallPage(pageKey(other)))
        loadPage(pageKey(other), () => loadView(other)).catch(() => undefined);
  }, [lists, view]);
  const [message, setMessage] = useState("");
  // Clock for this load; a reload after each change refreshes it.
  const [now, setNow] = useState(() => Date.now());
  const [more, setMore] = useState<{
    key: string;
    items: Booking[];
    cursor: string | null;
    status: "idle" | "loading" | "error";
  }>({ key: "", items: [], cursor: null, status: "idle" });

  function changed(_: BookingDetail, text: string) {
    setMessage(text);
    setNow(Date.now());
    setVersion((n) => n + 1);
  }

  const key = `${view}:${version}`;
  const extraPage = more.key === key ? more : null;
  const cursor = extraPage
    ? extraPage.cursor
    : state.status === "ready"
      ? state.data.primary.cursor
      : null;

  async function loadMore() {
    if (!cursor) return;
    setMore((current) => ({
      key,
      items: current.key === key ? current.items : [],
      cursor,
      status: "loading",
    }));
    try {
      const page = await listBookings(
        view === "past"
          ? { view: "past", limit: "20", cursor }
          : view === "upcoming"
            ? { view: "upcoming", status: "confirmed", limit: "20", cursor }
            : { view: "upcoming", status: "pending", limit: "50", cursor },
      );
      setMore((current) => ({
        key,
        items: [
          ...(current.key === key ? current.items : []),
          ...page.data.filter(
            (booking) => view !== "past" || booking.status !== "confirmed",
          ),
        ],
        cursor: page.meta.nextCursor,
        status: "idle",
      }));
    } catch {
      setMore((current) => ({ ...current, key, status: "error" }));
    }
  }

  return (
    <StudioScreen title="Appointments">
      <div className={styles.segments} role="tablist" aria-label="Show">
        {VIEWS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`appointments-${item.key}`}
            aria-selected={view === item.key}
            aria-controls="appointments-panel"
            className={styles.segment}
            onClick={() => {
              setMessage("");
              setNow(Date.now());
              // Only the address changes; the screen is already here.
              window.history.replaceState(
                null,
                "",
                item.key === "requests"
                  ? "/studio/appointments"
                  : `/studio/appointments?view=${item.key}`,
              );
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className={styles.status} role="status">
        {message}
      </p>
      <div
        id="appointments-panel"
        role="tabpanel"
        aria-labelledby={`appointments-${view}`}
      >
        {state.status === "loading" ? (
          <Loading label="Loading appointments…" />
        ) : state.status !== "ready" ? (
          <ErrorNote
            message={
              state.status === "error"
                ? state.message
                : "We couldn’t find your studio."
            }
            retry={retry}
          />
        ) : (
          <ViewBody
            view={view}
            lists={state.data}
            more={extraPage?.items ?? []}
            now={now}
            onChanged={changed}
          />
        )}
        {state.status === "ready" && cursor && (
          <div className={styles.more}>
            <button
              type="button"
              className={styles.outline}
              onClick={() => void loadMore()}
              disabled={extraPage?.status === "loading"}
            >
              {extraPage?.status === "loading" ? "Loading…" : "Show more"}
            </button>
            {extraPage?.status === "error" && (
              <p className={styles.fieldError} role="alert">
                We couldn’t load more. Try again.
              </p>
            )}
          </div>
        )}
      </div>
    </StudioScreen>
  );
}

function ViewBody({
  view,
  lists,
  more,
  now,
  onChanged,
}: {
  view: View;
  lists: Lists;
  more: Booking[];
  now: number;
  onChanged: (booking: BookingDetail, message: string) => void;
}) {
  const items = [...lists.primary.items, ...more].filter(
    // A request whose reply window passed no longer needs an answer.
    (booking) => view !== "requests" || !isExpired(booking, now),
  );
  const row = (booking: Booking, actions: boolean) => (
    <AppointmentRow
      key={booking.id}
      booking={booking}
      zone={zoneFor(booking, lists.zone)}
      now={now}
      actions={actions}
      onChanged={onChanged}
    />
  );

  if (view === "past")
    return (
      <>
        {lists.extra.length > 0 && (
          <section aria-labelledby="mark-title" className={styles.apptGroup}>
            <h2 id="mark-title" className={styles.apptGroupTitle}>
              Did these visits happen?
            </h2>
            <p className={styles.note}>
              Mark each one so your history stays accurate.
            </p>
            <ul className={styles.appts}>
              {lists.extra.map((booking) => row(booking, true))}
            </ul>
          </section>
        )}
        {items.length ? (
          <ul className={styles.appts} aria-label="Past appointments">
            {items.map((booking) => row(booking, false))}
          </ul>
        ) : (
          !lists.extra.length && (
            <div className={styles.empty}>
              <p>
                No past appointments yet. Completed, cancelled and missed visits
                show up here.
              </p>
            </div>
          )
        )}
      </>
    );

  if (!items.length)
    return (
      <div className={styles.empty}>
        <p>
          {view === "requests"
            ? "No requests waiting. When a client asks for a time, it appears here for you to confirm or decline."
            : "No confirmed appointments coming up."}
        </p>
        <Link href="/studio/share" className={styles.outline}>
          Share your page
        </Link>
      </div>
    );

  return (
    <ul
      className={styles.appts}
      aria-label={view === "requests" ? "Requests" : "Upcoming appointments"}
    >
      {items.map((booking) => row(booking, view === "requests"))}
    </ul>
  );
}

function AppointmentRow({
  booking,
  zone,
  now,
  actions,
  onChanged,
}: {
  booking: Booking;
  zone: string;
  now: number;
  actions: boolean;
  onChanged: (booking: BookingDetail, message: string) => void;
}) {
  const status = proStatus(booking, now);
  const deadline = booking.status === "pending" ? replyBy(zone, booking) : null;
  return (
    <li className={styles.appt}>
      <span className={styles.changeDate} aria-hidden="true">
        {formatInZone(zone, booking.startsAt, { day: "numeric" })}
        <small>
          {formatInZone(zone, booking.startsAt, { month: "short" })}
        </small>
      </span>
      <div className={styles.apptBody}>
        <Link
          href={`/studio/appointments/${booking.id}`}
          className={styles.apptLink}
        >
          <span className={styles.changeTitle}>{booking.service.name}</span>
          <span className="sr-only">, open details</span>
        </Link>
        <span className={styles.apptClient}>{clientName(booking)}</span>
        <span className={styles.changeMeta}>
          {when(zone, booking)}
          {booking.location?.label && ` · ${placeName(booking.location.label)}`}
          {" · "}
          {formatPrice(booking.service.priceMinor, booking.service.currency)}
        </span>
        {deadline && status.key === "pending" && (
          <span className={styles.apptDeadline}>
            Reply by {deadline} ({zoneName(zone)})
          </span>
        )}
      </div>
      {/* A request's reply-by line already says it is waiting. */}
      {status.key !== "pending" && (
        <span className={styles.apptStatus} data-status={status.key}>
          {status.label}
        </span>
      )}
      {actions && (
        <BookingActions
          booking={booking}
          zone={zone}
          now={now}
          onChanged={onChanged}
          compact
        />
      )}
    </li>
  );
}

// ------------------------------------------------------------ Detail

async function loadDetail(bookingId: string, signal: AbortSignal) {
  const [booking, studio] = await Promise.all([
    getBooking(bookingId, signal),
    getStudio(signal),
  ]);
  return { booking, zone: studio.timezone };
}

/** One appointment: who, what, when, where, their references, and what to do next. */
export function StudioAppointment({ bookingId }: { bookingId: string }) {
  const [state, retry] = useRemote(
    bookingId,
    (signal) => loadDetail(bookingId, signal),
    "We couldn’t load this appointment.",
  );
  const back = (
    <StudioScreen
      title="Appointment"
      back="/studio/appointments"
      backLabel="Back to appointments"
    >
      {state.status === "loading" ? (
        <Loading label="Loading the appointment…" />
      ) : state.status === "missing" ? (
        <div className={styles.empty}>
          <p>
            This appointment isn’t available. It may belong to another studio.
          </p>
          <Link href="/studio/appointments" className={styles.outline}>
            Back to appointments
          </Link>
        </div>
      ) : (
        state.status === "error" && (
          <ErrorNote message={state.message} retry={retry} />
        )
      )}
    </StudioScreen>
  );
  if (state.status !== "ready") return back;
  return (
    <AppointmentDetail
      key={state.data.booking.id}
      initial={state.data.booking}
      zone={zoneFor(state.data.booking, state.data.zone)}
    />
  );
}

function AppointmentDetail({
  initial,
  zone,
}: {
  initial: BookingDetail;
  zone: string;
}) {
  const [booking, setBooking] = useState(initial);
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const status = proStatus(booking, now, booking);
  const deadline = booking.status === "pending" ? replyBy(zone, booking) : null;
  const place = where(booking);
  const reason = writtenReason(booking);
  const changed = useCallback((next: BookingDetail, text: string) => {
    setBooking(next);
    setNow(Date.now());
    setMessage(text);
  }, []);

  return (
    <StudioScreen
      title={booking.service.name}
      back="/studio/appointments"
      backLabel="Back to appointments"
      lede={
        <>
          {clientName(booking)}
          {booking.client?.glowId && (
            <span className={styles.apptGlow}> @{booking.client.glowId}</span>
          )}
        </>
      }
    >
      <p className={styles.apptStatus} data-status={status.key}>
        {status.label}
      </p>
      <p className={styles.status} role="status">
        {message}
      </p>

      <dl className={styles.facts}>
        <dt>When</dt>
        <dd>
          {formatInZone(zone, booking.startsAt, {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
          , {formatTime(zone, booking.startsAt)}–
          {formatTime(zone, booking.endsAt)} ({zoneName(zone)})
        </dd>
        <dt>Service</dt>
        <dd>
          {booking.service.name} · {booking.service.durationMinutes} min ·{" "}
          {formatPrice(booking.service.priceMinor, booking.service.currency)}
        </dd>
        {place && (
          <>
            <dt>Where</dt>
            <dd>{place}</dd>
          </>
        )}
        <dt>Client</dt>
        <dd>
          {clientName(booking)}
          {booking.client?.glowId && ` (@${booking.client.glowId})`}
        </dd>
        {deadline && status.key === "pending" && (
          <>
            <dt>Reply by</dt>
            <dd>
              {deadline} ({zoneName(zone)}). After that the request expires and
              the time opens again.
            </dd>
          </>
        )}
        {booking.clientNote && (
          <>
            <dt>Client’s note</dt>
            <dd>{booking.clientNote}</dd>
          </>
        )}
        {booking.status === "cancelled" && reason && (
          <>
            <dt>Reason</dt>
            <dd>{reason}</dd>
          </>
        )}
      </dl>

      <BookingActions
        booking={booking}
        zone={zone}
        now={now}
        onChanged={changed}
      />

      {booking.references.length > 0 && (
        <section className={styles.section} aria-labelledby="refs-title">
          <h2 id="refs-title" className={styles.sectionTitle}>
            What they want
          </h2>
          <ul className={styles.refs}>
            {booking.references.map((reference) => (
              <li key={reference.mediaId}>
                <span className={styles.refImage}>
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
                        ? `Your Look ${reference.lookTitle}`
                        : `Reference photo from ${clientName(booking)}`
                    }
                    sizes="(min-width: 960px) 220px, 45vw"
                    eager
                  />
                </span>
                <span className={styles.changeMeta}>
                  {reference.lookTitle
                    ? `Your Look: ${reference.lookTitle}`
                    : "Client’s photo"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {booking.history.length > 0 && (
        <section className={styles.section} aria-labelledby="history-title">
          <h2 id="history-title" className={styles.sectionTitle}>
            History
          </h2>
          <ol className={styles.timeline}>
            {booking.history.map((step, index) => (
              <li key={index}>
                <span>{historyLabel(step, booking)}</span>
                {step.createdAt && (
                  <span className={styles.changeMeta}>
                    {formatInZone(zone, step.createdAt, {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </StudioScreen>
  );
}

/** Each change in plain words; anyone but the client and the clock is you. */
function historyLabel(
  step: BookingDetail["history"][number],
  booking: BookingDetail,
) {
  const byMe =
    !!step.changedByUserId && step.changedByUserId !== booking.clientUserId;
  switch (step.toStatus) {
    case "pending":
      return `Requested by ${clientName(booking)}`;
    case "confirmed":
      return byMe ? "Confirmed by you" : "Confirmed";
    case "completed":
      return "Marked completed";
    case "no_show":
      return "Marked no-show";
    case "cancelled":
      if (!step.changedByUserId) return "Expired without a reply";
      if (step.fromStatus === "pending" && byMe) return "Declined by you";
      return byMe ? "Cancelled by you" : `Cancelled by ${clientName(booking)}`;
  }
}
