"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type MouseEvent, type ReactNode } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { isExpired, listBookings } from "@/components/booking/booking-api";
import { useNow, useRemote } from "@/components/booking/booking-shared";
import { dayKey, localDay } from "@/components/booking/booking-time";
import page from "@/components/booking/booking.module.css";
import { ProfessionalProfile } from "@/components/booking/professional-profile";
import { formatPrice } from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { GlowFeedHeader } from "@/components/glowfeed/glowfeed-header";
import { fitName } from "@/lib/fit-name";
import { type Account, signOut } from "@/lib/styleup-api";

import styles from "./owner-profile.module.css";
import { Panel } from "./panel";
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
import { StudioAvailability } from "./studio-availability";
import { StudioDetails } from "./studio-details";
import { DAYS, StudioHours } from "./studio-hours";
import { StudioLocations } from "./studio-locations";
import { LookEditor } from "./studio-looks";
import {
  durationLabel,
  ServiceEditor,
  StudioServices,
} from "./studio-services";
import { StudioPublic, StudioShare } from "./studio-share";
import {
  ErrorNote,
  REQUIREMENTS,
  SETUP,
  StudioPhoto,
  StudioScreen,
} from "./studio-shell";
import studio from "./studio.module.css";

async function loadStudio(signal: AbortSignal, now: number) {
  const profile = await getStudio(signal);
  const today = dayKey(localDay(profile.timezone, now));
  const [
    readiness,
    locations,
    services,
    looks,
    hours,
    exceptions,
    worlds,
    waiting,
  ] = await Promise.all([
    getReadiness(signal),
    getLocations(signal),
    getServices(signal),
    getMyLooks(signal),
    getWorkingHours(signal),
    getExceptions(today, signal),
    getMemberships(signal),
    // Requests waiting for an answer; the page still works without the count.
    listBookings(
      { view: "upcoming", status: "pending", limit: "50" },
      signal,
    ).catch(() => null),
  ]);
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
      : 0,
  };
}

type Studio = Awaited<ReturnType<typeof loadStudio>>;

/** Where setup carries on: the first step whose data is still missing. */
function resumeAt({ readiness, looks }: Studio) {
  const done = (key: string) =>
    readiness.steps.find((step) => step.key === key)?.done ?? true;
  if (!done("world_joined")) return SETUP[0].href;
  if (!done("profile_basics") || !done("location_added")) return SETUP[1].href;
  if (!done("service_added")) return SETUP[2].href;
  if (!looks.length) return SETUP[3].href;
  if (!done("working_hours_set")) return SETUP[4].href;
  return SETUP[5].href;
}

type Open =
  | { kind: "look" | "service"; id: string | null }
  | {
      kind:
        | "details"
        | "locations"
        | "services"
        | "hours"
        | "availability"
        | "public"
        | "share"
        | "settings";
    };

/** Editors that open over the page, by the address of their own screen. */
const PANELS: Record<string, Exclude<Open["kind"], "look" | "service">> = {
  "/studio/details": "details",
  "/studio/locations": "locations",
  "/studio/services": "services",
  "/studio/hours": "hours",
  "/studio/availability": "availability",
  "/studio/public": "public",
  "/studio/share": "share",
};

const TABS = ["Portfolio", "Services", "Hours", "About"] as const;
type Tab = (typeof TABS)[number];

/**
 * A professional's own GlowID. It is laid out like the public page, with an
 * edit button on every part; "View as public" shows the page others get.
 */
export function OwnerProfile({ account }: { account: Account }) {
  const now = useNow();
  const [asPublic, setAsPublic] = useState(false);
  const [state, reload] = useRemote(
    "studio",
    (signal) => loadStudio(signal, now),
    "We couldn’t load your GlowID.",
    "studio",
  );

  if (asPublic)
    return (
      <ProfessionalProfile
        identifier={account.glowId ?? ""}
        preview
        onExit={() => {
          setAsPublic(false);
          window.scrollTo({ top: 0, behavior: "instant" });
        }}
      />
    );
  if (state.status === "ready")
    return (
      // The page colour covers the room under the bottom tabs too.
      <div className={page.underTabs}>
        <GlowFeedHeader overPhoto />
        <Owner
          studio={state.data}
          account={account}
          reload={reload}
          viewPublic={() => {
            setAsPublic(true);
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        />
        <ProTabs />
      </div>
    );
  if (state.status === "loading")
    return (
      <>
        <GlowFeedHeader overPhoto />
        <main aria-busy="true">
          <Loading screen label="Opening GlowID…" />
        </main>
      </>
    );
  return (
    <>
      <GlowFeedHeader overPhoto />
      <main className={page.unavailable}>
        <ErrorNote
          message={
            state.status === "error"
              ? state.message
              : "We couldn’t find your GlowID."
          }
          retry={reload}
        />
      </main>
    </>
  );
}

function Owner({
  studio: data,
  account,
  reload,
  viewPublic,
}: {
  studio: Studio;
  account: Account;
  reload: () => void;
  viewPublic: () => void;
}) {
  const { profile, readiness, locations, services, looks } = data;
  const [open, setOpen] = useState<Open | null>(null);
  const [tab, setTab] = useState<Tab>("Portfolio");
  const id = useId();
  const primary =
    locations.find((location) => location.isPrimary) ?? locations[0];
  const world =
    data.worlds.find((item) => item.capabilities.booking) ?? data.worlds[0];
  const where = [profile.businessName, primary?.city]
    .filter(Boolean)
    .join(", ");
  const labels = new Map(locations.map((item) => [item.id, item.label]));

  /** Links to an editor open it here instead of leaving the page. */
  function keepHere(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element).closest("a");
    const kind = link && PANELS[link.getAttribute("href") ?? ""];
    if (!kind) return;
    event.preventDefault();
    setOpen({ kind });
  }

  return (
    <main className={page.profile}>
      <div className={page.profilePhoto}>
        <StudioPhoto
          accessUrl={profile.avatar?.accessUrl}
          name={profile.displayName}
          sizes="(min-width: 960px) 50vw, 100vw"
          className={styles.photo!}
        />
        <button
          type="button"
          className={styles.photoEdit}
          onClick={() => setOpen({ kind: "details" })}
        >
          <Pencil />
          {profile.avatar ? "Change photo" : "Add a photo"}
        </button>
      </div>

      <div className={`${page.profileBody} ${styles.body}`}>
        <div className={page.profileIntro}>
          <h1 className={page.profileName} style={fitName(profile.displayName)}>
            {profile.displayName}
          </h1>
          <div className={page.profileFacts}>
            <p>
              {profile.bio ?? "Add a short bio so clients know your work."}
              {where && (
                <>
                  <br />
                  {where}.
                </>
              )}
            </p>
            <Edit
              label="Edit profile"
              onClick={() => setOpen({ kind: "details" })}
            />
          </div>
          <p className={styles.handle}>
            @{profile.glowId}
            {world && `, ${world.name}`}
          </p>
        </div>

        <div className={styles.actions}>
          <button type="button" className={page.primary} onClick={viewPublic}>
            View as public
          </button>
          <button
            type="button"
            className={page.outline}
            onClick={() => setOpen({ kind: "share" })}
          >
            Share
          </button>
          <button
            type="button"
            className={page.outline}
            onClick={() => setOpen({ kind: "settings" })}
          >
            Settings
          </button>
        </div>

        <ul className={styles.status}>
          <li>
            <button type="button" onClick={() => setOpen({ kind: "public" })}>
              <span data-live={profile.isPublic || undefined}>
                {profile.isPublic ? "Your page is live" : "Your page is hidden"}
              </span>
              <strong>{profile.isPublic ? "Change" : "Publish"}</strong>
            </button>
          </li>
          <li>
            <Link href="/studio/appointments">
              <span>
                {data.waiting
                  ? `${data.waiting} ${data.waiting === 1 ? "request" : "requests"} waiting`
                  : "No requests waiting"}
              </span>
              <strong>Appointments</strong>
            </Link>
          </li>
        </ul>

        {!readiness.booking.ready && (
          <section
            className={studio.readiness}
            aria-labelledby={`${id}-ready`}
            onClickCapture={keepHere}
          >
            <h2 id={`${id}-ready`}>Booking isn’t open yet</h2>
            <p>Clients can book you once these are done.</p>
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
            <Link href={resumeAt(data)} className={studio.primary}>
              Continue setup
            </Link>
          </section>
        )}

        <div className={page.profileTabs} role="tablist" aria-label="Profile">
          {TABS.map((name, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`${id}-${name}`}
              aria-controls={`${id}-panel`}
              aria-selected={tab === name}
              tabIndex={tab === name ? 0 : -1}
              className={page.profileTab}
              onClick={() => setTab(name)}
              onKeyDown={(event) => {
                const step =
                  event.key === "ArrowRight"
                    ? 1
                    : event.key === "ArrowLeft"
                      ? TABS.length - 1
                      : 0;
                if (!step) return;
                event.preventDefault();
                const next = TABS[(i + step) % TABS.length]!;
                setTab(next);
                document.getElementById(`${id}-${next}`)?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>

        <section
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={`${id}-${tab}`}
          className={page.profilePanel}
        >
          {tab === "Portfolio" && (
            <>
              <button
                type="button"
                className={styles.add}
                onClick={() => setOpen({ kind: "look", id: null })}
              >
                {looks.length ? "+ Add Look" : "Add your first Look"}
              </button>
              <ul className={page.portfolio}>
                {looks.map((look) => {
                  const image = [...look.images].sort(
                    (a, b) => a.position - b.position,
                  )[0];
                  return (
                    <li key={look.id}>
                      <button
                        type="button"
                        className={styles.look}
                        aria-label={`Edit ${look.title}${look.status === "draft" ? ", draft" : ""}`}
                        onClick={() => setOpen({ kind: "look", id: look.id })}
                      >
                        <span className={page.portfolioMedia}>
                          {image && (
                            <LookPhoto
                              image={image}
                              alt=""
                              sizes="(min-width: 960px) 20vw, 45vw"
                            />
                          )}
                          <span className={styles.lookEdit}>
                            <Pencil />
                          </span>
                          {look.status === "draft" && (
                            <span className={studio.draft}>Draft</span>
                          )}
                        </span>
                        <span className={page.portfolioTitle}>
                          {look.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {tab === "Services" && (
            <>
              <button
                type="button"
                className={styles.add}
                onClick={() => setOpen({ kind: "service", id: null })}
              >
                {services.length ? "+ Add service" : "Add your first service"}
              </button>
              <ul className={styles.lines}>
                {services.map((service) => (
                  <li key={service.id}>
                    <div>
                      <strong>{service.name}</strong>
                      <p>
                        {formatPrice(service.priceMinor, service.currency)},{" "}
                        {durationLabel(service.durationMinutes)}
                        {!service.isActive && ". Hidden from clients"}
                      </p>
                      {service.description && <p>{service.description}</p>}
                    </div>
                    <Edit
                      label={`Edit ${service.name}`}
                      onClick={() =>
                        setOpen({ kind: "service", id: service.id })
                      }
                    />
                  </li>
                ))}
              </ul>
            </>
          )}

          {tab === "Hours" && (
            <>
              <Section
                title="Your week"
                label="Edit your week"
                onEdit={() => setOpen({ kind: "hours" })}
              >
                <dl className={styles.week}>
                  {DAYS.map((day, i) => {
                    const spans = data.hours.filter(
                      (item) => item.dayOfWeek === i + 1,
                    );
                    return (
                      <div key={day}>
                        <dt>{day}</dt>
                        <dd>
                          {spans.length
                            ? spans.map((span, n) => (
                                <span key={n}>
                                  {span.startTime.slice(0, 5)}–
                                  {span.endTime.slice(0, 5)}
                                  {span.locationId &&
                                    labels.has(span.locationId) &&
                                    `, ${labels.get(span.locationId)}`}
                                </span>
                              ))
                            : "Closed"}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </Section>
              <Section
                title="Days off and extra hours"
                label="Edit days off and extra hours"
                onEdit={() => setOpen({ kind: "availability" })}
              >
                <p>
                  {data.exceptions.length
                    ? `${data.exceptions.length} ${data.exceptions.length === 1 ? "change" : "changes"} coming up.`
                    : "Nothing planned."}
                </p>
              </Section>
            </>
          )}

          {tab === "About" && (
            <>
              <Section
                title="About"
                label="Edit about"
                onEdit={() => setOpen({ kind: "details" })}
              >
                <p>{profile.bio ?? "No bio yet."}</p>
                {profile.websiteUrl && (
                  <p>{profile.websiteUrl.replace(/^https?:\/\//, "")}</p>
                )}
              </Section>
              <Section
                title="Where"
                label="Edit locations"
                onEdit={() => setOpen({ kind: "locations" })}
              >
                {locations.length ? (
                  locations.map((location) => (
                    <p key={location.id}>
                      {[
                        location.label,
                        location.isAddressPublic && location.addressLine1,
                        location.city,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  ))
                ) : (
                  <p>No location yet.</p>
                )}
              </Section>
              <section className={styles.section}>
                <div>
                  <h2>Beauty Worlds</h2>
                  <Link
                    href="/onboarding"
                    className={styles.edit}
                    aria-label="Edit Beauty Worlds"
                  >
                    <Pencil />
                  </Link>
                </div>
                <p>
                  {data.worlds.map((item) => item.name).join(", ") ||
                    "None joined yet."}
                </p>
              </section>
            </>
          )}
        </section>
      </div>

      {open && (
        <Panel
          key={JSON.stringify(open)}
          label="Edit your GlowID"
          onClose={() => {
            setOpen(null);
            reload();
          }}
        >
          <div onClickCapture={keepHere}>
            {open.kind === "details" && <StudioDetails />}
            {open.kind === "locations" && <StudioLocations />}
            {open.kind === "services" && <StudioServices />}
            {open.kind === "hours" && <StudioHours />}
            {open.kind === "availability" && <StudioAvailability />}
            {open.kind === "public" && <StudioPublic />}
            {open.kind === "share" && <StudioShare />}
            {open.kind === "look" && <LookEditor lookId={open.id} />}
            {open.kind === "service" && <ServiceEditor serviceId={open.id} />}
            {open.kind === "settings" && <Settings account={account} />}
          </div>
        </Panel>
      )}
    </main>
  );
}

/** Email and sign out, for clients and professionals alike. */
export function Settings({
  account,
  children,
}: {
  account: Account;
  children?: ReactNode;
}) {
  const router = useRouter();
  const task = useSubmit(true);
  return (
    <StudioScreen title="Settings">
      <dl className={styles.facts}>
        <dt>Email</dt>
        <dd>{account.email}</dd>
        <dt>Account</dt>
        <dd>
          {account.role === "PROFESSIONAL"
            ? "Professional account"
            : "Client account"}
        </dd>
      </dl>
      {children}
      <button
        className={studio.quiet}
        data-tone="danger"
        type="button"
        disabled={task.pending}
        onClick={() =>
          void task.run(async () => {
            await signOut();
            router.replace(`/login?role=${account.role.toLowerCase()}`);
          }, "We couldn’t sign you out. Try again.")
        }
      >
        Sign out
      </button>
      {task.error && <ErrorNote message={task.error} />}
    </StudioScreen>
  );
}

function Section({
  title,
  label,
  onEdit,
  children,
}: {
  title: string;
  label: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      <div>
        <h2>{title}</h2>
        <Edit label={label} onClick={onEdit} />
      </div>
      {children}
    </section>
  );
}

export function Edit({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.edit}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Pencil />
    </button>
  );
}

export function Pencil() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 19l1-4L16.5 4.5l3 3L9 18l-4 1zM14 7l3 3" />
    </svg>
  );
}
