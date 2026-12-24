"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useSubmit } from "@/components/auth/auth-controls";
import { isExpired, listBookings } from "@/components/booking/booking-api";
import { useNow, useRemote } from "@/components/booking/booking-shared";
import { dayKey, localDay } from "@/components/booking/booking-time";
import { write, type Account } from "@/lib/styleup-api";

import { ProTabs } from "./pro-tabs";
import {
  getExceptions,
  getLocations,
  getMemberships,
  getMyLooks,
  getReadiness,
  getServices,
  getStudio,
  getWorkingHours,
} from "./studio-api";
import {
  Arrow,
  ErrorNote,
  REQUIREMENTS,
  SETUP,
  StudioPhoto,
} from "./studio-shell";
import styles from "./studio.module.css";

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

async function loadStudio(signal: AbortSignal, now: number) {
  const profile = await getStudio(signal);
  const today = dayKey(localDay(profile.timezone, now));
  const [readiness, locations, services, looks, hours, exceptions, worlds] =
    await Promise.all([
      getReadiness(signal),
      getLocations(signal),
      getServices(signal),
      getMyLooks(signal),
      getWorkingHours(signal),
      getExceptions(today, signal),
      getMemberships(signal),
    ]);
  // Requests waiting for an answer; only the count is shown here.
  const waiting = await listBookings(
    { view: "upcoming", status: "pending", limit: "50" },
    signal,
  ).catch(() => null);
  return {
    profile,
    readiness,
    locations: locations.filter((location) => location.isActive),
    services: services.items,
    looks: looks.items,
    hours: hours.intervals,
    exceptions: exceptions.items,
    worlds,
    waiting: waiting
      ? waiting.data.filter((booking) => !isExpired(booking, now)).length
      : null,
  };
}

type Studio = Awaited<ReturnType<typeof loadStudio>>;

/** Where setup carries on: the first step whose data is still missing. */
function resumeAt(studio: Studio) {
  const { readiness, looks } = studio;
  const done = (key: string) =>
    readiness.steps.find((step) => step.key === key)?.done ?? true;
  if (!done("world_joined")) return SETUP[0].href;
  if (!done("profile_basics") || !done("location_added")) return SETUP[1].href;
  if (!looks.length) return SETUP[2].href;
  if (!done("service_added")) return SETUP[3].href;
  if (!done("working_hours_set")) return SETUP[4].href;
  return SETUP[5].href;
}

/**
 * The professional's own GlowID: their private studio, with a row for each
 * part of the business. Clients see the public page at /glowid/{id} instead.
 */
export function StudioHome({ account }: { account: Account }) {
  const now = useNow();
  const [state, retry] = useRemote(
    "studio",
    (signal) => loadStudio(signal, now),
    "We couldn’t load your studio.",
  );

  if (state.status === "loading")
    return (
      <main className={styles.home} aria-busy="true">
        <div className={styles.homeHead} />
        <div className={styles.homeBody}>
          <p className={styles.loading} role="status">
            Loading your studio…
          </p>
        </div>
      </main>
    );
  if (state.status !== "ready")
    return (
      <main className={styles.screen}>
        <div className={styles.screenInner}>
          <ErrorNote
            message={
              state.status === "error"
                ? state.message
                : "We couldn’t find your studio."
            }
            retry={retry}
          />
        </div>
      </main>
    );
  return <Home studio={state.data} account={account} />;
}

function Home({ studio, account }: { studio: Studio; account: Account }) {
  const router = useRouter();
  const task = useSubmit(true);
  const { profile, readiness, locations, services, looks } = studio;
  const primary =
    locations.find((location) => location.isPrimary) ?? locations[0];
  const world =
    studio.worlds.find((item) => item.capabilities.booking) ?? studio.worlds[0];
  const meta = [profile.businessName, world?.name].filter(Boolean).join(" · ");
  const missing = readiness.booking.requirements.filter((item) => !item.done);
  const activeServices = services.filter((service) => service.isActive);
  const published = looks.filter((look) => look.status === "published");
  const daysOpen = new Set(studio.hours.map((item) => item.dayOfWeek)).size;

  const rows = [
    {
      href: "/studio/details",
      label: "Studio details",
      meta: primary ? primary.city : "Name, address",
    },
    {
      href: "/studio/public",
      label: "Public profile",
      meta: profile.isPublic ? "Live" : "Hidden",
    },
    {
      href: "/studio/looks",
      label: "Portfolio",
      meta: looks.length
        ? published.length === looks.length
          ? plural(looks.length, "Look")
          : `${plural(looks.length, "Look")}, ${published.length} live`
        : "Add Looks",
    },
    {
      href: "/studio/services",
      label: "Services",
      meta: services.length
        ? plural(activeServices.length, "service") + " on menu"
        : "Prices, duration",
    },
    {
      href: "/studio/hours",
      label: "Working hours",
      meta: daysOpen ? plural(daysOpen, "day") + " a week" : "Not set",
    },
    {
      href: "/studio/availability",
      label: "Availability",
      meta: studio.exceptions.length
        ? plural(studio.exceptions.length, "change") + " ahead"
        : "Days off, extra hours",
    },
    {
      href: "/studio/appointments",
      label: "Appointments",
      meta:
        studio.waiting === null
          ? "Requests"
          : studio.waiting
            ? plural(studio.waiting, "request") + " waiting"
            : "No requests waiting",
    },
    { href: "/studio/share", label: "Share profile", meta: "Link and QR" },
    {
      href: "/onboarding",
      label: "Beauty Worlds",
      meta: world?.name ?? "Join",
    },
  ];

  return (
    <>
      <main className={styles.home}>
        <header className={styles.homeHead}>
          <div className={styles.homeText}>
            <h1 className={styles.homeName}>{profile.displayName}</h1>
            {meta && <p className={styles.homeMeta}>{meta}</p>}
            <p className={styles.homeMeta}>@{profile.glowId}</p>
            <Link
              href={
                profile.isPublic
                  ? `/glowid/${encodeURIComponent(profile.glowId)}`
                  : "/studio/preview"
              }
              className={styles.homeLink}
            >
              {profile.isPublic
                ? "View your public page"
                : "Preview your hidden page"}
            </Link>
          </div>
          <StudioPhoto
            accessUrl={profile.avatar?.accessUrl}
            name={profile.displayName}
            sizes="(min-width: 960px) 42vw, 44vw"
            className={styles.homePhoto}
          />
        </header>

        <div className={styles.homeBody}>
          {!readiness.booking.ready && (
            <section className={styles.readiness} aria-labelledby="ready-title">
              <h2 id="ready-title">Booking isn’t open yet</h2>
              <p>
                Clients can book you once{" "}
                {missing.length === 1 ? "this is" : "these are"} done. What you
                save is kept, so you can finish any time.
              </p>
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
              <Link href={resumeAt(studio)} className={styles.primary}>
                Continue setup
              </Link>
            </section>
          )}

          <nav aria-label="Your studio">
            <ul className={styles.rows}>
              {rows.map((row) => (
                <li key={row.href}>
                  <Link href={row.href} className={styles.row}>
                    <span className={styles.rowLabel}>{row.label}</span>
                    <span className={styles.rowMeta}>{row.meta}</span>
                    <Arrow />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.account}>
            <p>{account.email}</p>
            <p>Professional account</p>
            <button
              className={styles.quiet}
              type="button"
              disabled={task.pending}
              onClick={() =>
                void task.run(async () => {
                  await write("/api/auth/sign-out", {});
                  router.replace("/login");
                }, "We couldn’t sign you out. Try again.")
              }
            >
              Sign out
            </button>
            {task.error && <ErrorNote message={task.error} />}
          </div>
        </div>
      </main>
      <ProTabs />
    </>
  );
}
