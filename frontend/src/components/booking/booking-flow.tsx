"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Loading } from "@/components/ui/loading";
import { useAccount } from "@/components/auth/auth-controls";
import {
  formatPrice,
  getLook,
  lookBookingHref,
  LOOK_ID,
  type LookImage,
  type PublicLook,
} from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import page from "@/components/glowfeed/glowfeed.module.css";
import { usePhotoUploads } from "@/components/onboarding/use-photo-uploads";
import { StudioPhoto } from "@/components/studio/studio-shell";
import { StepBar } from "@/components/ui/step-bar";
import { forgetReturn, rememberReturn } from "@/lib/return-path";
import { errorMessage, RequestError } from "@/lib/styleup-api";

import {
  COMES_TO_YOU,
  bookingProblem,
  createBooking,
  getBookingEntry,
  getProfessional,
  getSlots,
  type BookingDetail,
  type BookingEntry,
  type BookingRequest,
  type Professional,
  type PublicLocation,
  type Slot,
} from "./booking-api";
import {
  ElsewhereLink,
  ErrorBox,
  PageBack,
  useNow,
  useRemote,
  type Remote,
} from "./booking-shared";
import {
  addDays,
  dayKey,
  differentZone,
  formatDay,
  formatInZone,
  formatTime,
  localDay,
  localHour,
  parseDayKey,
  startOfDay,
  zoneName,
  type LocalDay,
} from "./booking-time";
import styles from "./booking.module.css";

type Step = "menu" | "time" | "review";
const STEPS: Step[] = ["menu", "time", "review"];
const TITLES: Record<Step, string> = {
  menu: "Choose a service",
  time: "Choose a time",
  review: "Check your request",
};
const WEEK = 7;
/** Weeks a client can page through; the server's horizon still decides. */
const MAX_WEEKS = 5;
const MAX_REFERENCES = 5;

type Selection = {
  step: Step;
  service?: string;
  location?: string;
  date?: string;
  start?: string;
  look?: string;
  ref?: string;
};

const UUID = /^[0-9a-f-]{36}$/i;

function readSelection(params: URLSearchParams): Selection {
  const step = params.get("step");
  const pick = (name: string, pattern: RegExp) => {
    const value = params.get(name);
    return value && pattern.test(value) ? value : undefined;
  };
  return {
    step: step === "time" || step === "review" ? step : "menu",
    service: pick("service", UUID),
    location: pick("location", UUID),
    date: parseDayKey(params.get("date")) ? params.get("date")! : undefined,
    start: pick("start", /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/),
    look: pick("look", LOOK_ID),
    ref: pick("ref", LOOK_ID),
  };
}

function selectionQuery(selection: Selection) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(selection))
    if (value) params.set(key, value);
  return params.toString();
}

function coverOf(look: PublicLook): LookImage | undefined {
  return [...look.images].sort((a, b) => a.position - b.position)[0];
}

const place = (location?: PublicLocation) =>
  location ? [location.label, location.city].filter(Boolean).join(", ") : "";

type ProfessionalState = readonly [Remote<Professional>, () => void];

/**
 * The same steps inside a Look's own page: the Look stays on screen, the steps
 * live in its address and a sent request is answered in place.
 */
type Embed = {
  look: PublicLook;
  professional: ProfessionalState;
  onSent: (booking: BookingDetail) => void;
};
const EmbedContext = createContext<Embed | null>(null);

/** Where a selection lives: the Look's page when embedded, else `/book`. */
function hrefFor(
  embed: Embed | null,
  identifier: string,
  selection: Selection,
) {
  if (!embed) return `/book/${identifier}?${selectionQuery(selection)}`;
  const path = `/looks/${embed.look.publicId}`;
  return selection.step === "menu"
    ? path
    : `${path}?${selectionQuery({ ...selection, look: undefined })}`;
}

/** Changes the address without leaving the page or asking the server for it. */
function setAddress(url: string, replace: boolean) {
  window.history[replace ? "replaceState" : "pushState"](null, "", url);
}

/** Opens the steps on a Look's page at the times for one of its services. */
export function openLookBooking(look: PublicLook, service: string) {
  setAddress(lookBookingHref(look.publicId, service), false);
}

/** The service being booked on a Look's page, if its steps are open. */
export function lookBookingService(look: PublicLook, params: URLSearchParams) {
  const { step, service } = readSelection(params);
  return step === "menu"
    ? undefined
    : look.services.find(
        (item) => item.id === service && item.booking.eligible,
      );
}

export function LookBookingSteps(embed: Embed) {
  return (
    <EmbedContext value={embed}>
      <Flow
        identifier={embed.look.professional.slug}
        professional={embed.professional}
      />
    </EmbedContext>
  );
}

/**
 * Book an appointment with a professional: choose a service, a time and
 * references, then request it. Every choice lives in the address, so back,
 * refresh and shared links keep it; times come only from the server.
 */
export function BookingFlow({ identifier }: { identifier: string }) {
  return (
    <MemberPage className={page.page} guestHeader>
      <Screen identifier={identifier} />
    </MemberPage>
  );
}

/** The professional's latest Look, or their photo, beside the steps. */
function Screen({ identifier }: { identifier: string }) {
  const look = readSelection(
    new URLSearchParams(useSearchParams().toString()),
  ).look;
  const professional = useRemote(
    identifier,
    (signal) => getProfessional(identifier, signal),
    "We couldn’t load this professional.",
  );
  const [state] = professional;
  if (state.status === "missing")
    return (
      <Unavailable
        title="This profile isn’t available"
        body="The professional may have paused their profile."
      />
    );
  const pro = state.status === "ready" ? state.data : undefined;
  const latest = pro?.portfolio.items[0];
  const cover = latest && coverOf(latest);
  return (
    <main className={`${page.look} ${styles.flow}`}>
      <PageBack
        href={look ? `/looks/${look}` : `/p/${identifier}`}
        label={look ? "Back to the Look" : "Back to the profile"}
      />
      <div className={`${page.lookMedia} ${styles.flowArt}`} aria-hidden="true">
        {cover ? (
          <LookPhoto
            image={cover}
            alt=""
            sizes="(min-width: 960px) 700px, 1px"
            eager
          />
        ) : (
          pro && (
            <StudioPhoto
              name={pro.displayName}
              accessUrl={pro.avatar?.accessUrl}
              sizes="700px"
              className={styles.flowPortrait}
            />
          )
        )}
      </div>
      <Flow identifier={identifier} professional={professional} />
    </main>
  );
}

function BackArrow() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d="M10 3 5 8l5 5" />
    </svg>
  );
}

function Flow({
  identifier,
  professional: [professional, retryProfessional],
}: {
  identifier: string;
  professional: ProfessionalState;
}) {
  const router = useRouter();
  const embed = useContext(EmbedContext);
  const params = useSearchParams();
  const embeddedLook = embed?.look.publicId;
  const selection = useMemo(() => {
    const read = readSelection(new URLSearchParams(params.toString()));
    return embeddedLook ? { ...read, look: embeddedLook } : read;
  }, [embeddedLook, params]);
  const go = (next: Partial<Selection>, replace = false) => {
    const url = hrefFor(embed, identifier, { ...selection, ...next });
    if (embed) setAddress(url, replace);
    else if (replace) router.replace(url, { scroll: false });
    else router.push(url);
  };

  // Kept here rather than in the last step, so going back to the times and
  // returning doesn't lose the photos.
  const photos = usePhotoUploads("appointment_reference");

  // Moving between steps puts focus on the new step's heading, so keyboard
  // and screen reader users start at the top of what changed.
  const shownStep = useRef<Step | null>(null);
  useEffect(() => {
    const heading = document.querySelector<HTMLElement>("[data-step-title]");
    if (!heading) return;
    const step = heading.closest<HTMLElement>("[data-step]")?.dataset
      .step as Step;
    if (embeddedLook) {
      if (shownStep.current !== step) {
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({
          // Phones show one thing at a time, so the step takes the screen.
          block: matchMedia("(min-width: 960px)").matches ? "nearest" : "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
      }
    } else if (shownStep.current && shownStep.current !== step) heading.focus();
    shownStep.current = step;
  });

  const [fetchedLook] = useRemote(
    embed ? null : (selection.look ?? null),
    (signal) => getLook(selection.look!, signal),
    "We couldn’t load this Look.",
  );
  const look: Remote<PublicLook> = embed
    ? { status: "ready", data: embed.look }
    : fetchedLook;
  // The Look is the booking's origin only when it links the chosen service;
  // otherwise it still travels with the request as a reference.
  const lookReady = look.status === "ready" ? look.data : undefined;
  const lookLinked =
    !!lookReady &&
    !!selection.service &&
    lookReady.services.some((service) => service.id === selection.service);
  const waitingForLook = !!selection.look && look.status === "loading";
  const entryKey =
    selection.service && !waitingForLook
      ? `${selection.service}:${lookLinked ? selection.look : ""}`
      : null;
  const [entry, retryEntry] = useRemote(
    entryKey,
    (signal) =>
      getBookingEntry(
        identifier,
        selection.service!,
        lookLinked ? selection.look : undefined,
        signal,
      ),
    "We couldn’t load this service.",
  );

  if (professional.status === "loading")
    return (
      <Shell step={selection.step}>
        <Loading label={embed ? "Loading times…" : "Loading services…"} />
      </Shell>
    );
  if (professional.status !== "ready")
    return (
      <Shell step={selection.step}>
        <ErrorBox
          message={
            professional.status === "error"
              ? professional.message
              : "The professional may have paused their profile."
          }
          retry={retryProfessional}
        />
      </Shell>
    );

  const pro = professional.data;
  const step: Step =
    selection.step !== "menu" && !selection.service ? "menu" : selection.step;

  if (step === "menu")
    return (
      <MenuStep
        pro={pro}
        selection={selection}
        look={lookReady}
        onChoose={(service) =>
          go(
            {
              service,
              step: "menu",
              start:
                service === selection.service ? selection.start : undefined,
            },
            true,
          )
        }
        onNext={() => go({ step: "time" })}
      />
    );

  if (entry.status !== "ready")
    return (
      <Shell step={step} pro={pro}>
        {entry.status === "loading" ? (
          <Loading label="Loading times…" />
        ) : entry.status === "missing" ? (
          <ErrorBox
            message={
              embed
                ? "This service isn’t open for booking right now."
                : "This service isn’t open for booking right now. Choose another service."
            }
            retry={() =>
              go(
                { step: "menu", service: undefined, start: undefined },
                !!embed,
              )
            }
            action={embed ? "Back to the Look" : "Back to services"}
          />
        ) : (
          <ErrorBox message={entry.message} retry={retryEntry} />
        )}
      </Shell>
    );

  const locations = entry.data.locations;
  const location =
    locations.find((item) => item.id === selection.location) ?? locations[0];

  if (step === "time" || !selection.start || !location)
    return (
      <TimeStep
        pro={pro}
        entry={entry.data}
        location={location}
        selection={selection}
        onChange={(next) => go(next, true)}
        onNext={() => go({ step: "review", location: location?.id })}
      />
    );

  return (
    <ReviewStep
      pro={pro}
      entry={entry.data}
      location={location}
      selection={selection}
      look={lookReady}
      lookLinked={lookLinked}
      photos={photos}
      onChooseRef={(ref) => go({ ref }, true)}
      onSlotTaken={() => go({ step: "time", start: undefined })}
    />
  );
}

function Unavailable({ title, body }: { title: string; body: string }) {
  return (
    <main className={styles.unavailable}>
      <h1>{title}</h1>
      <p>{body}</p>
      <ElsewhereLink />
    </main>
  );
}

/**
 * One step's card. On its own screen the title, progress and professional sit
 * above it; on a Look's page the title is part of the card.
 */
function Shell({
  step,
  pro,
  lede,
  children,
  footer,
  back,
}: {
  step: Step;
  pro?: Professional;
  /** The step's own summary; without it the step is still loading. */
  lede?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  const embed = useContext(EmbedContext);
  const body = (
    <>
      {children}
      {footer && <div className={styles.stepFooter}>{footer}</div>}
    </>
  );
  if (embed)
    return (
      <div data-step={step}>
        <button
          type="button"
          className={styles.stepBack}
          onClick={() =>
            setAddress(back?.href ?? `/looks/${embed.look.publicId}`, true)
          }
        >
          <BackArrow />
          {back?.label ?? "Back to the Look"}
        </button>
        {lede && (
          <header>
            <h2 className={styles.stepTitle} tabIndex={-1} data-step-title>
              {TITLES[step]}
            </h2>
            <p className={styles.stepText}>{lede}</p>
          </header>
        )}
        {body}
      </div>
    );
  const position = STEPS.indexOf(step) + 1;
  return (
    <div className={page.lookPanel} data-step={step}>
      <div className={styles.stepProgress}>
        <p>
          Step {position} of {STEPS.length}
        </p>
        <StepBar current={position} total={STEPS.length} />
      </div>
      <h1
        className={`${page.lookTitle} ${styles.screenTitle}`}
        tabIndex={-1}
        data-step-title
      >
        {TITLES[step]}
      </h1>
      {pro && (
        <div className={page.lookPro}>
          <StudioPhoto
            name={pro.displayName}
            accessUrl={pro.avatar?.accessUrl}
            sizes="46px"
            className={page.lookAvatar}
          />
          <span className={page.lookProName}>
            {pro.displayName}{" "}
            <span className={page.cardHandle}>
              @{pro.glowId}
              {pro.businessName && ` at ${pro.businessName}`}
            </span>
          </span>
        </div>
      )}
      <section
        className={styles.lookBooking}
        data-open
        aria-label={TITLES[step]}
      >
        <div>
          {back && (
            <Link href={back.href} className={styles.stepBack}>
              <BackArrow />
              {back.label}
            </Link>
          )}
          {lede && <p className={styles.stepText}>{lede}</p>}
          {body}
        </div>
      </section>
    </div>
  );
}

function MenuStep({
  pro,
  selection,
  look,
  onChoose,
  onNext,
}: {
  pro: Professional;
  selection: Selection;
  look?: PublicLook;
  onChoose: (serviceId: string) => void;
  onNext: () => void;
}) {
  const services = pro.services;
  const chosen = services.find((service) => service.id === selection.service);
  return (
    <Shell
      step="menu"
      pro={pro}
      lede={
        look && (
          <>
            Booking from the Look <strong>{look.title}</strong>
          </>
        )
      }
      footer={
        <button
          type="button"
          className={styles.primary}
          disabled={!chosen?.booking.eligible}
          onClick={onNext}
        >
          Choose a time
        </button>
      }
    >
      {services.length ? (
        <fieldset className={styles.choices}>
          <legend className="sr-only">Choose a service</legend>
          {services.map((service) => {
            const bookable = service.booking.eligible;
            return (
              <label key={service.id} className={styles.choice}>
                <input
                  type="radio"
                  name="service"
                  value={service.id}
                  checked={service.id === selection.service}
                  disabled={!bookable}
                  onChange={() => onChoose(service.id)}
                />
                <span className={styles.choiceName}>{service.name}</span>
                <strong className={styles.choicePrice}>
                  {formatPrice(service.priceMinor, service.currency)}
                </strong>
                <span className={styles.choiceText}>
                  {service.durationMinutes} min
                  {!bookable && ", not bookable right now"}
                </span>
                {service.description && (
                  <span className={styles.choiceText}>
                    {service.description}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
      ) : (
        <p className={styles.empty}>
          {pro.displayName} hasn’t added bookable services yet.
        </p>
      )}
    </Shell>
  );
}

type DayState = Record<string, boolean | undefined>;

function TimeStep({
  pro,
  entry,
  location,
  selection,
  onChange,
  onNext,
}: {
  pro: Professional;
  entry: BookingEntry;
  location?: PublicLocation;
  selection: Selection;
  onChange: (next: Partial<Selection>) => void;
  onNext: () => void;
}) {
  const embed = useContext(EmbedContext);
  const zone = entry.professional.timezone;
  const now = useNow();
  const today = useMemo(() => localDay(zone, now), [zone, now]);
  const firstOpen = entry.nextAvailableAt
    ? localDay(zone, Date.parse(entry.nextAvailableAt))
    : today;
  const selectedDay = parseDayKey(selection.date) ?? firstOpen;
  const offset = Math.max(
    0,
    Math.round(
      (Date.UTC(selectedDay.year, selectedDay.month - 1, selectedDay.day) -
        Date.UTC(today.year, today.month - 1, today.day)) /
        86_400_000,
    ),
  );
  const week = Math.min(MAX_WEEKS - 1, Math.floor(offset / WEEK));
  const days = Array.from({ length: WEEK }, (_, i) =>
    addDays(today, week * WEEK + i),
  );
  const locationId = location?.id;

  // Which days of this week have any time at all (one slot each).
  const [open, setOpen] = useState<{ key: string; days: DayState }>({
    key: "",
    days: {},
  });
  const weekKey = `${entry.serviceId}:${locationId}:${dayKey(days[0]!)}`;
  useEffect(() => {
    if (!locationId) return;
    const controller = new AbortController();
    Promise.all(
      days.map((day) =>
        getSlots(
          pro.slug,
          entry.serviceId,
          locationId,
          startOfDay(zone, day),
          startOfDay(zone, addDays(day, 1)),
          { limit: 1, signal: controller.signal },
        ).then(
          (slots) => [dayKey(day), slots.length > 0] as const,
          () => [dayKey(day), undefined] as const,
        ),
      ),
    ).then((pairs) => {
      if (!controller.signal.aborted)
        setOpen({ key: weekKey, days: Object.fromEntries(pairs) });
    });
    return () => controller.abort();
    // weekKey names the days, service and place being checked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekKey]);
  const openDays = open.key === weekKey ? open.days : {};

  const dayRange = [
    startOfDay(zone, selectedDay),
    startOfDay(zone, addDays(selectedDay, 1)),
  ] as const;
  const slotKey = locationId
    ? `${entry.serviceId}:${locationId}:${dayKey(selectedDay)}`
    : null;
  const [slots, retrySlots] = useRemote<Slot[]>(
    slotKey,
    (signal) =>
      getSlots(pro.slug, entry.serviceId, locationId!, ...dayRange, { signal }),
    "We couldn’t load times for this day.",
  );

  const requestedStart =
    !selection.location || selection.location === locationId
      ? selection.start
      : undefined;
  const chosen =
    slots.status === "ready"
      ? slots.data.find((slot) => slot.startsAt === requestedStart)
      : undefined;
  const stale = slots.status === "ready" && !!selection.start && !chosen;
  const groups = useMemo(() => {
    if (slots.status !== "ready") return [];
    const named: [string, Slot[]][] = [
      ["Morning", []],
      ["Afternoon", []],
      ["Evening", []],
    ];
    for (const slot of slots.data) {
      const hour = localHour(zone, Date.parse(slot.startsAt));
      named[hour < 12 ? 0 : hour < 17 ? 1 : 2]![1].push(slot);
    }
    return named.filter(([, list]) => list.length);
  }, [slots, zone]);

  const choose = (day: LocalDay) =>
    onChange({ date: dayKey(day), start: undefined });

  return (
    <Shell
      step="time"
      pro={pro}
      lede={`${entry.name}, ${entry.durationMinutes} min, ${formatPrice(entry.priceMinor, entry.currency)}`}
      back={{
        href: hrefFor(embed, pro.slug, { ...selection, step: "menu" }),
        label: embed ? "Back to the Look" : "Back to services",
      }}
      footer={
        <button
          type="button"
          className={styles.primary}
          disabled={!chosen}
          onClick={onNext}
        >
          Review booking
        </button>
      }
    >
      {entry.locations.length > 1 && (
        <fieldset className={styles.places}>
          <legend>Where</legend>
          {entry.locations.map((item) => (
            <label
              key={item.id}
              className={styles.place}
              data-selected={item.id === locationId || undefined}
            >
              <input
                type="radio"
                name="location"
                value={item.id}
                checked={item.id === locationId}
                onChange={() =>
                  onChange({ location: item.id, start: undefined })
                }
              />
              {place(item)}
            </label>
          ))}
        </fieldset>
      )}

      <div className={styles.week}>
        <button
          type="button"
          className={styles.weekMove}
          aria-label="Earlier days"
          disabled={week === 0}
          onClick={() => choose(addDays(today, (week - 1) * WEEK))}
        >
          ‹
        </button>
        <ol className={styles.days} aria-label="Days">
          {days.map((day) => {
            const key = dayKey(day);
            const closed = openDays[key] === false;
            const selected = key === dayKey(selectedDay);
            return (
              <li key={key}>
                <button
                  type="button"
                  className={styles.day}
                  aria-pressed={selected}
                  data-closed={closed || undefined}
                  aria-label={`${formatDay(day, { weekday: "long", month: "long", day: "numeric" })}${closed ? ", no times" : ""}`}
                  onClick={() => choose(day)}
                >
                  <span>{formatDay(day, { weekday: "short" })}</span>
                  <strong>{day.day}</strong>
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          className={styles.weekMove}
          aria-label="Later days"
          disabled={week >= MAX_WEEKS - 1}
          onClick={() => choose(addDays(today, (week + 1) * WEEK))}
        >
          ›
        </button>
      </div>

      <p className={styles.chosenDay} aria-live="polite">
        {formatDay(selectedDay, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </p>
      {differentZone(zone) && (
        <p className={styles.zoneNote}>Times are in {zoneName(zone)}.</p>
      )}
      {stale && (
        <p className={styles.warning} role="status">
          That time is no longer available. Choose another.
        </p>
      )}

      {slots.status === "loading" ? (
        <div className={styles.slotSkeleton} role="status">
          <span className="sr-only">Loading times…</span>
        </div>
      ) : slots.status === "error" ? (
        <ErrorBox message={slots.message} retry={retrySlots} />
      ) : slots.status === "missing" ? (
        <ErrorBox message="This service isn’t open for booking right now." />
      ) : groups.length ? (
        <div className={styles.slotGroups}>
          {groups.map(([name, list]) => (
            <fieldset key={name} className={styles.slotGroup}>
              <legend>{name}</legend>
              <div className={styles.slotList}>
                {list.map((slot) => {
                  const selected = slot.startsAt === requestedStart;
                  return (
                    <button
                      key={slot.startsAt}
                      type="button"
                      className={styles.slot}
                      aria-pressed={selected}
                      onClick={() =>
                        onChange({
                          start: slot.startsAt,
                          location: slot.locationId,
                          date: dayKey(selectedDay),
                        })
                      }
                    >
                      {formatTime(zone, slot.startsAt)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>
          No times on {formatDay(selectedDay, { weekday: "long" })}. Try another
          day.
        </p>
      )}
    </Shell>
  );
}

/** A stable Idempotency-Key per request, so a retry never books twice. */
function keyFor(body: BookingRequest) {
  const name = `styleup.booking-key:${JSON.stringify(body)}`;
  try {
    const saved = sessionStorage.getItem(name);
    if (saved) return saved;
    const key = crypto.randomUUID();
    sessionStorage.setItem(name, key);
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

function ReviewStep({
  pro,
  entry,
  location,
  selection,
  look,
  lookLinked,
  photos,
  onChooseRef,
  onSlotTaken,
}: {
  pro: Professional;
  entry: BookingEntry;
  location: PublicLocation;
  selection: Selection;
  look?: PublicLook;
  lookLinked: boolean;
  photos: ReturnType<typeof usePhotoUploads>;
  onChooseRef: (ref: string | undefined) => void;
  onSlotTaken: () => void;
}) {
  const router = useRouter();
  const embed = useContext(EmbedContext);
  const { account } = useAccount();
  const zone = entry.professional.timezone;
  const start = selection.start!;
  const here = hrefFor(embed, pro.slug, selection);
  const needsVerification =
    !!account && account.emailVerificationRequired && !account.emailVerified;
  const canRequest = account?.role === "CLIENT" && !needsVerification;

  // The professional travels, so the request says where to.
  const homeVisit = location.label === COMES_TO_YOU;
  const [visitAddress, setVisitAddress] = useState("");
  const [addressMissing, setAddressMissing] = useState(false);
  const addressInput = useRef<HTMLInputElement>(null);

  const { uploads } = photos;
  const [tooMany, setTooMany] = useState(0);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<
    | { kind: "slot" | "service" | "session" | "verify" }
    | { kind: "error"; message: string }
  >();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (canRequest) forgetReturn();
  }, [canRequest]);

  const others = pro.portfolio.items
    .filter((item) => item.publicId !== selection.look)
    .slice(0, 3);
  const origin = look;
  const ref =
    selection.ref && selection.ref !== selection.look
      ? selection.ref
      : undefined;
  const used = (origin ? 1 : 0) + (ref ? 1 : 0) + uploads.length;

  function addPhotos(files: File[]) {
    const room = MAX_REFERENCES - used;
    setTooMany(files.length > room ? room : 0);
    setProblem(undefined);
    photos.add(files.slice(0, room));
  }

  async function submit() {
    if (busy.current) return;
    if (photos.busy) return;
    if (photos.failed) {
      setProblem({
        kind: "error",
        message: "Some photos didn’t upload. Try them again or remove them.",
      });
      return;
    }
    if (homeVisit && !visitAddress.trim()) {
      setAddressMissing(true);
      addressInput.current?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    setProblem(undefined);
    const body: BookingRequest = {
      serviceId: entry.serviceId,
      locationId: location.id,
      startsAt: start,
      ...(homeVisit
        ? { clientNote: `Visit address: ${visitAddress.trim()}` }
        : {}),
      ...(origin && lookLinked ? { lookPublicId: origin.publicId } : {}),
      ...(origin && !lookLinked
        ? { referenceLookPublicId: origin.publicId }
        : ref
          ? { referenceLookPublicId: ref }
          : {}),
      referenceMediaIds: uploads.flatMap(({ id }) => id ?? []),
    };
    // With an unlinked origin Look as the reference, a second Look can't be
    // added: the API takes one reference Look besides the origin.
    if (origin && lookLinked && ref) body.referenceLookPublicId = ref;
    try {
      const booking = await createBooking(body, keyFor(body));
      photos.keep();
      forgetReturn();
      if (embed) {
        setAddress(`/looks/${embed.look.publicId}`, true);
        embed.onSent(booking);
      } else router.replace(`/bookings/${booking.id}?sent=1`);
    } catch (error) {
      busy.current = false;
      setPending(false);
      const kind = bookingProblem(error);
      if (kind) setProblem({ kind });
      else if (error instanceof RequestError && error.status === 401) {
        rememberReturn(here);
        setProblem({ kind: "session" });
      } else if (
        error instanceof RequestError &&
        error.code === "EMAIL_NOT_VERIFIED"
      )
        setProblem({ kind: "verify" });
      else if (
        error instanceof RequestError &&
        error.code === "VALIDATION_ERROR"
      )
        setProblem({
          kind: "error",
          message:
            "One of your photos couldn’t be attached. Remove it and try again.",
        });
      else
        setProblem({
          kind: "error",
          message: errorMessage(
            error,
            "We couldn’t send your request. Try again.",
          ),
        });
    }
  }

  const signIn = (path: string) => {
    rememberReturn(here);
    router.push(path);
  };
  const first = pro.displayName;

  return (
    <Shell
      step="review"
      pro={pro}
      lede={
        origin
          ? `Add photos if you want to show ${first} more than this Look.`
          : `Add photos to show ${first} what you mean.`
      }
      back={{
        href: hrefFor(embed, pro.slug, { ...selection, step: "time" }),
        label: "Back to times",
      }}
      footer={
        account === undefined ? null : canRequest ? (
          <button
            type="button"
            className={styles.primary}
            onClick={submit}
            disabled={pending || photos.busy || problem?.kind === "slot"}
          >
            {pending ? "Sending request…" : "Request appointment"}
          </button>
        ) : account === null ? (
          <>
            <button
              type="button"
              className={styles.primary}
              onClick={() => signIn("/login")}
            >
              Sign in to request
            </button>
            <button
              type="button"
              className={styles.ghost}
              onClick={() => signIn("/signup?role=client")}
            >
              New to StyleUp? Join
            </button>
          </>
        ) : needsVerification ? (
          <button
            type="button"
            className={styles.primary}
            onClick={() => signIn("/verify-email")}
          >
            Verify your email to request
          </button>
        ) : null
      }
    >
      <div className={styles.refs}>
        {origin && (
          <figure className={styles.ref} data-selected>
            {coverOf(origin) && (
              <LookPhoto image={coverOf(origin)!} alt="" sizes="96px" eager />
            )}
            <figcaption>From this Look</figcaption>
          </figure>
        )}
        {others.map((item) => {
          const cover = coverOf(item);
          const selected = ref === item.publicId;
          const full = !selected && used >= MAX_REFERENCES;
          return (
            <button
              key={item.publicId}
              type="button"
              className={styles.ref}
              aria-pressed={selected}
              disabled={full || (!!origin && !lookLinked)}
              aria-label={`${selected ? "Remove" : "Add"} the Look ${item.title}`}
              onClick={() => onChooseRef(selected ? undefined : item.publicId)}
            >
              {cover && <LookPhoto image={cover} alt="" sizes="96px" eager />}
            </button>
          );
        })}
        {uploads.map((upload) => (
          <figure
            key={upload.key}
            className={styles.ref}
            data-selected={upload.status === "ready" || undefined}
            data-state={upload.status}
          >
            {/* A local preview of the chosen file, before it is uploaded. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upload.preview} alt="" />
            {upload.status === "failed" && upload.canRetry ? (
              <button
                type="button"
                className={styles.refRetry}
                aria-label="Try this photo again"
                onClick={() => {
                  setProblem(undefined);
                  photos.retry(upload.key);
                }}
              >
                Try again
              </button>
            ) : (
              <figcaption>
                {upload.status === "failed"
                  ? "Can’t be used"
                  : upload.status === "ready"
                    ? "Your photo"
                    : upload.status === "waiting"
                      ? "Waiting…"
                      : upload.status === "checking"
                        ? "Checking…"
                        : `Uploading ${upload.progress}%`}
              </figcaption>
            )}
            <button
              type="button"
              className={styles.refRemove}
              aria-label="Remove this photo"
              onClick={() => {
                setProblem(undefined);
                setTooMany(0);
                photos.remove(upload.key);
              }}
            >
              ×
            </button>
          </figure>
        ))}
        {canRequest && used < MAX_REFERENCES && (
          <>
            <button
              type="button"
              className={styles.refUpload}
              onClick={() => fileInput.current?.click()}
            >
              + Upload
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              multiple
              hidden
              aria-label="Upload reference photos"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                if (files.length) addPhotos(files);
              }}
            />
          </>
        )}
      </div>
      {account === null && (
        <p className={styles.refHint}>Sign in to add your own photos.</p>
      )}
      {canRequest && (
        <p className={styles.refHint} role="status">
          {tooMany > 0
            ? `You can send up to ${MAX_REFERENCES} photos${origin ? ", with this Look" : ""}. Added the first ${tooMany}.`
            : `Up to ${MAX_REFERENCES} photos${origin ? ", with this Look" : ""}.`}
        </p>
      )}
      {[...new Set(uploads.flatMap(({ problem }) => problem ?? []))].map(
        (problem) => (
          <p key={problem} className={styles.refHint} role="alert">
            {problem}
          </p>
        ),
      )}

      {homeVisit && canRequest && (
        <div className={styles.visitAddress}>
          <label htmlFor="visit-address">Your address</label>
          <input
            ref={addressInput}
            id="visit-address"
            value={visitAddress}
            onChange={(event) => {
              setVisitAddress(event.currentTarget.value);
              setAddressMissing(false);
            }}
            autoComplete="street-address"
            placeholder="Street, apartment and postal code"
            maxLength={300}
            required
            aria-invalid={addressMissing || undefined}
            aria-describedby="visit-address-help"
          />
          <small id="visit-address-help">
            {addressMissing
              ? `Enter the address ${first} should come to.`
              : `${first} comes to you. Only they see this address.`}
          </small>
        </div>
      )}

      <section className={styles.ticket} aria-label="Your appointment">
        <div className={styles.ticketWhen}>
          <p className={styles.ticketDate}>
            {formatInZone(zone, start, {
              weekday: "long",
              day: "numeric",
              month: "short",
            })}
          </p>
          <p className={styles.ticketTime}>
            {formatTime(zone, start)}
            {differentZone(zone) && <span> {zoneName(zone)}</span>}
          </p>
        </div>
        <div className={styles.ticketWhat}>
          <p className={styles.ticketService}>
            {entry.name}
            <strong>{formatPrice(entry.priceMinor, entry.currency)}</strong>
          </p>
          <p>
            {pro.displayName} · {entry.durationMinutes} min
          </p>
          <p>{place(location)}</p>
        </div>
      </section>

      <p className={styles.terms}>
        Your visit is booked once {first} confirms. Nothing is charged in the
        app. You can cancel any time before your appointment starts.
      </p>

      {account && !canRequest && !needsVerification && (
        <p className={styles.warning}>
          Appointments are booked from a client account. Sign in as a client to
          request this time.
        </p>
      )}
      {problem?.kind === "slot" && (
        <ErrorBox
          message="That time was just taken. Choose another time."
          retry={onSlotTaken}
          action="Choose another time"
        />
      )}
      {problem?.kind === "service" && (
        <ErrorBox
          message={`This service can’t be booked right now. See ${pro.displayName}’s other services.`}
          retry={() => router.push(`/p/${pro.slug}`)}
          action="Back to the profile"
        />
      )}
      {problem?.kind === "session" && (
        <ErrorBox
          message="Your session ended. Sign in again to send your request."
          retry={() => router.push("/login")}
          action="Sign in"
        />
      )}
      {problem?.kind === "verify" && (
        <ErrorBox
          message="Verify your email before requesting an appointment."
          retry={() => signIn("/verify-email")}
          action="Verify email"
        />
      )}
      {problem?.kind === "error" && (
        <ErrorBox message={problem.message} retry={submit} />
      )}
    </Shell>
  );
}
