"use client";

import Link from "next/link";
import { useState } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import {
  listBookings,
  statusLabel,
  isExpired,
} from "@/components/booking/booking-api";
import { useNow, useRemote } from "@/components/booking/booking-shared";
import { formatInZone, zoneName } from "@/components/booking/booking-time";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { RequestError } from "@/lib/styleup-api";

import { QrCode } from "./qr-code";
import {
  getMyLooks,
  getReadiness,
  getStudio,
  updateStudio,
  type StudioProfile,
} from "./studio-api";
import {
  ErrorNote,
  REQUIREMENTS,
  StudioPhoto,
  StudioScreen,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

/** What publishing still needs, from the server's PROFILE_INCOMPLETE details. */
function publishProblem(error: unknown) {
  if (!(error instanceof RequestError) || error.code !== "PROFILE_INCOMPLETE")
    return null;
  if (error.fields.includes("email_verified"))
    return "Verify your email before publishing your page.";
  return "Add your name and a short biography in Studio details before publishing.";
}

/** Publishes the page, explaining what is missing if the server refuses. */
function usePublish(onDone: (profile: StudioProfile) => void) {
  const task = useSubmit(true);
  const [problem, setProblem] = useState("");
  const run = (isPublic: boolean) =>
    task.run(async () => {
      setProblem("");
      try {
        onDone(await updateStudio({ isPublic }));
        task.setStatus(
          isPublic ? "Your page is live." : "Your page is hidden.",
        );
      } catch (cause) {
        const why = publishProblem(cause);
        if (!why) throw cause;
        setProblem(why);
      }
    }, "We couldn’t update your page. Try again.");
  return { task, problem, run };
}

async function loadShare(signal: AbortSignal) {
  const [profile, looks] = await Promise.all([
    getStudio(signal),
    getMyLooks(signal),
  ]);
  const cover = looks.items
    .filter((look) => look.status === "published")
    .map((look) => [...look.images].sort((a, b) => a.position - b.position)[0])
    .find(Boolean);
  return { profile, cover: cover ?? null };
}

/** Share your work: the page card with a QR code, copy link and native share. */
export function StudioShare() {
  const setup = useSetupMode();
  const [state, retry] = useRemote(
    "share",
    loadShare,
    "We couldn’t load your page.",
  );
  if (state.status === "ready") return <Share {...state.data} setup={setup} />;
  return (
    <StudioScreen title="Share your work" setup={setup ? "share" : undefined}>
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading your page…
        </p>
      ) : (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find it."
          }
          retry={retry}
        />
      )}
    </StudioScreen>
  );
}

function Share({
  profile: initial,
  cover,
  setup,
}: {
  profile: StudioProfile;
  cover: Awaited<ReturnType<typeof loadShare>>["cover"];
  setup: boolean;
}) {
  const [profile, setProfile] = useState(initial);
  const publish = usePublish(setProfile);
  const [copied, setCopied] = useState("");
  const url = profile.shareUrl;
  const shortUrl = url.replace(/^https?:\/\//, "");
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const path = `/glowid/${encodeURIComponent(profile.glowId)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copied.");
    } catch {
      setCopied(`Copy this link: ${url}`);
    }
  }

  return (
    <StudioScreen title="Share your work" setup={setup ? "share" : undefined}>
      <figure className={styles.card}>
        <div className={styles.cardMedia}>
          {cover ? (
            <LookPhoto
              image={cover}
              alt=""
              sizes="(min-width: 768px) 460px, 90vw"
              eager
            />
          ) : (
            <StudioPhoto
              accessUrl={profile.avatar?.accessUrl}
              name={profile.displayName}
              sizes="(min-width: 768px) 460px, 90vw"
              className={styles.cardMedia}
            />
          )}
        </div>
        <figcaption className={styles.cardBody}>
          <div>
            <p className={styles.cardName}>{profile.displayName}</p>
            <p className={styles.cardUrl}>{shortUrl}</p>
          </div>
          <div className={styles.qr}>
            <QrCode value={url} label={`QR code for ${shortUrl}`} />
          </div>
        </figcaption>
      </figure>

      {!profile.isPublic && (
        <div className={styles.notice}>
          <strong>Your page is hidden</strong>
          <p>Publish it so this link and QR code open for clients.</p>
          <button
            type="button"
            className={styles.outline}
            disabled={publish.task.pending}
            onClick={() => void publish.run(true)}
          >
            {publish.task.pending ? "Publishing…" : "Publish my page"}
          </button>
          {publish.problem && (
            <p className={styles.fieldError} role="alert">
              {publish.problem}{" "}
              <Link href="/studio/details">Open Studio details</Link>
            </p>
          )}
        </div>
      )}
      {publish.task.error && <ErrorNote message={publish.task.error} />}

      <div className={styles.shareActions}>
        <p className={styles.status} role="status">
          {copied || publish.task.status}
        </p>
        <button
          type="button"
          className={styles.primary}
          onClick={() => void copy()}
        >
          Copy link
        </button>
        {canShare && (
          <button
            type="button"
            className={styles.outline}
            onClick={() =>
              void navigator
                .share({ title: profile.displayName, url })
                .catch(() => undefined)
            }
          >
            Share
          </button>
        )}
        {profile.isPublic && (
          <Link href={path} className={styles.outline}>
            Open my page
          </Link>
        )}
        {setup && (
          <Link href="/account" className={styles.quiet}>
            Finish setup
          </Link>
        )}
      </div>
    </StudioScreen>
  );
}

async function loadPublic(signal: AbortSignal) {
  const [profile, readiness] = await Promise.all([
    getStudio(signal),
    getReadiness(signal),
  ]);
  return { profile, readiness };
}

/** Public profile: publish or hide the page, and what booking still needs. */
export function StudioPublic() {
  const [state, retry] = useRemote(
    "public",
    loadPublic,
    "We couldn’t load your page.",
  );
  return (
    <StudioScreen title="Public profile">
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading your page…
        </p>
      ) : state.status === "ready" ? (
        <PublicPage {...state.data} />
      ) : (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find it."
          }
          retry={retry}
        />
      )}
    </StudioScreen>
  );
}

function PublicPage({
  profile: initial,
  readiness: initialReadiness,
}: Awaited<ReturnType<typeof loadPublic>>) {
  const [profile, setProfile] = useState(initial);
  const [readiness, setReadiness] = useState(initialReadiness);
  const publish = usePublish(async (next) => {
    setProfile(next);
    setReadiness(await getReadiness());
  });
  const path = `/glowid/${encodeURIComponent(profile.glowId)}`;

  return (
    <>
      <div className={styles.notice}>
        <strong>
          {profile.isPublic ? "Your page is live" : "Your page is hidden"}
        </strong>
        <p>
          {profile.isPublic
            ? "Anyone with your link can see your Looks, menu and city."
            : "Only you can see your studio. Publish your page when it’s ready."}
        </p>
        <div className={styles.cropActions}>
          <button
            type="button"
            className={profile.isPublic ? styles.outline : styles.primary}
            disabled={publish.task.pending}
            onClick={() => void publish.run(!profile.isPublic)}
          >
            {publish.task.pending
              ? "Saving…"
              : profile.isPublic
                ? "Hide my page"
                : "Publish my page"}
          </button>
          {profile.isPublic && (
            <Link href={path} className={styles.outline}>
              Preview
            </Link>
          )}
        </div>
        <p className={styles.status} role="status">
          {publish.task.status}
        </p>
        {publish.problem && (
          <p className={styles.fieldError} role="alert">
            {publish.problem}{" "}
            <Link href="/studio/details">Open Studio details</Link>
          </p>
        )}
      </div>
      {publish.task.error && <ErrorNote message={publish.task.error} />}

      <section className={styles.section} aria-labelledby="booking-title">
        <h2 id="booking-title" className={styles.sectionTitle}>
          {readiness.booking.ready
            ? "Booking is open"
            : "Before clients can book"}
        </h2>
        <div className={styles.readiness}>
          <ul>
            {readiness.booking.requirements.map((item) => (
              <li key={item.key} data-done={item.done || undefined}>
                {item.done ? (
                  REQUIREMENTS[item.key].label
                ) : (
                  <Link href={REQUIREMENTS[item.key].href}>
                    {REQUIREMENTS[item.key].label}
                  </Link>
                )}
                <span className="sr-only">
                  {item.done ? ", done" : ", to do"}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className={styles.note}>
          Publishing shows your page. Booking opens once every step above is
          done.
        </p>
      </section>
    </>
  );
}

async function loadDiary(signal: AbortSignal) {
  const [profile, bookings] = await Promise.all([
    getStudio(signal),
    listBookings({ view: "upcoming", limit: "50" }, signal),
  ]);
  return { profile, bookings: bookings.data };
}

/**
 * Appointments, read-only for now: the professional's real upcoming bookings.
 * Confirming and declining from here is the next piece of work.
 */
export function StudioAppointments() {
  const now = useNow();
  const [state, retry] = useRemote(
    "diary",
    loadDiary,
    "We couldn’t load your appointments.",
  );
  return (
    <StudioScreen
      title="Appointments"
      lede="Requests and visits clients have booked with you."
    >
      <div className={styles.notice}>
        <strong>Confirming requests comes next</strong>
        <p>
          You can’t confirm or decline requests in StyleUp yet. A request nobody
          confirms expires at the time shown.
        </p>
      </div>
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading your appointments…
        </p>
      ) : state.status !== "ready" ? (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find them."
          }
          retry={retry}
        />
      ) : state.data.bookings.filter((booking) => !isExpired(booking, now))
          .length ? (
        <ul className={styles.diary}>
          {state.data.bookings
            .filter((booking) => !isExpired(booking, now))
            .map((booking) => {
              const zone =
                booking.location?.timezone ?? state.data.profile.timezone;
              return (
                <li key={booking.id}>
                  <span className={styles.changeDate} aria-hidden="true">
                    {formatInZone(zone, booking.startsAt, { day: "numeric" })}
                    <small>
                      {formatInZone(zone, booking.startsAt, { month: "short" })}
                    </small>
                  </span>
                  <span>
                    <span className={styles.changeTitle}>
                      {booking.service.name}
                    </span>
                    <br />
                    <span className={styles.changeMeta}>
                      {formatInZone(zone, booking.startsAt, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {booking.location?.label &&
                        ` · ${booking.location.label}`}
                      {" · "}
                      {formatPrice(
                        booking.service.priceMinor,
                        booking.service.currency,
                      )}
                    </span>
                    {booking.status === "pending" &&
                      booking.pendingExpiresAt && (
                        <>
                          <br />
                          <span className={styles.changeMeta}>
                            Expires{" "}
                            {formatInZone(zone, booking.pendingExpiresAt, {
                              weekday: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            ({zoneName(zone)})
                          </span>
                        </>
                      )}
                  </span>
                  <span
                    className={styles.diaryStatus}
                    data-status={booking.status}
                  >
                    {booking.status === "pending"
                      ? "Waiting for you"
                      : statusLabel(booking, now)}
                  </span>
                </li>
              );
            })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>No upcoming appointments yet.</p>
          <Link href="/studio/share" className={styles.outline}>
            Share your page
          </Link>
        </div>
      )}
    </StudioScreen>
  );
}
