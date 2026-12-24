"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import { useRemote } from "@/components/booking/booking-shared";
import { FEED_WORLD, formatPrice } from "@/components/glowfeed/feed-api";

import {
  createService,
  getLocations,
  getMemberships,
  getService,
  getServices,
  joinWorld,
  updateService,
  type Service,
} from "./studio-api";
import {
  described,
  ErrorNote,
  Field,
  nextSetup,
  StudioScreen,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

const EURO =
  "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
const BY_COUNTRY: Record<string, string> = {
  US: "USD",
  GB: "GBP",
  CA: "CAD",
  AU: "AUD",
  NZ: "NZD",
  CH: "CHF",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  AE: "AED",
  IN: "INR",
  PK: "PKR",
  ZA: "ZAR",
  JP: "JPY",
  SG: "SGD",
  HK: "HKD",
  MX: "MXN",
  BR: "BRL",
  ...Object.fromEntries(EURO.map((code) => [code, "EUR"])),
};
const CURRENCIES = [...new Set(Object.values(BY_COUNTRY))].sort();

const DURATIONS = [
  ...Array.from({ length: 16 }, (_, i) => (i + 1) * 15),
  ...Array.from({ length: 16 }, (_, i) => 240 + (i + 1) * 30),
];

function digits(currency: string) {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Your menu: every service with its price, length and whether clients see it. */
export function StudioServices() {
  const setup = useSetupMode();
  const router = useRouter();
  const [state, retry] = useRemote(
    "services",
    (signal) => getServices(signal),
    "We couldn’t load your menu.",
  );
  const query = setup ? "?setup=1" : "";

  return (
    <StudioScreen
      title="Your menu"
      setup={setup ? "services" : undefined}
      action={
        <Link href={`/studio/services/new${query}`} className={styles.add}>
          + Add
        </Link>
      }
    >
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading your menu…
        </p>
      ) : state.status !== "ready" ? (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find it."
          }
          retry={retry}
        />
      ) : state.data.items.length ? (
        <ul className={styles.menu}>
          {[...state.data.items]
            .sort(
              (a, b) =>
                Number(b.isActive) - Number(a.isActive) ||
                a.name.localeCompare(b.name),
            )
            .map((service) => (
              <li key={service.id}>
                <Link
                  href={`/studio/services/${service.id}${query}`}
                  className={styles.serviceRow}
                  data-hidden={!service.isActive || undefined}
                >
                  <span className={styles.serviceName}>{service.name}</span>
                  <span className={styles.servicePrice}>
                    {formatPrice(service.priceMinor, service.currency)}
                  </span>
                  <span className={styles.serviceMeta}>
                    {durationLabel(service.durationMinutes)} ·{" "}
                    {service.isActive ? "Bookable" : "Hidden"}
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>
            Add what clients can book, with its price and how long it takes.
          </p>
          <Link
            href={`/studio/services/new${query}`}
            className={styles.primary}
          >
            Add your first service
          </Link>
        </div>
      )}
      {state.status === "ready" && state.data.items.length > 0 && (
        <p className={styles.note}>
          Hidden services stay off your menu. Booked appointments keep the price
          and length they were booked with.
        </p>
      )}
      {setup && (
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => router.push(nextSetup("services"))}
          >
            {state.status === "ready" && state.data.items.length
              ? "Continue"
              : "Skip for now"}
          </button>
        </div>
      )}
    </StudioScreen>
  );
}

async function loadService(serviceId: string | null, signal: AbortSignal) {
  const [service, services, locations, worlds] = await Promise.all([
    serviceId ? getService(serviceId, signal) : Promise.resolve(null),
    getServices(signal),
    getLocations(signal),
    getMemberships(signal),
  ]);
  const primary =
    locations.find((location) => location.isActive && location.isPrimary) ??
    locations.find((location) => location.isActive);
  return {
    service,
    currency:
      service?.currency ??
      services.items[0]?.currency ??
      (primary && BY_COUNTRY[primary.countryCode]) ??
      "USD",
    member: worlds.some(
      (world) => world.slug === FEED_WORLD && world.capabilities.booking,
    ),
  };
}

/** Add or edit one service. */
export function ServiceEditor({ serviceId }: { serviceId: string | null }) {
  const setup = useSetupMode();
  const [state, retry] = useRemote(
    serviceId ?? "new",
    (signal) => loadService(serviceId, signal),
    "We couldn’t open this service.",
  );
  const back = setup ? "/studio/services?setup=1" : "/studio/services";
  const title = serviceId ? "Edit service" : "New service";
  if (state.status === "ready")
    return <Editor {...state.data} back={back} title={title} />;
  return (
    <StudioScreen title={title} back={back} backLabel="Back to your menu">
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading…
        </p>
      ) : (
        <ErrorNote
          message={
            state.status === "missing"
              ? "This service isn’t on your menu."
              : state.message
          }
          retry={state.status === "error" ? retry : undefined}
        />
      )}
    </StudioScreen>
  );
}

type Form = {
  name: string;
  description: string;
  price: string;
  currency: string;
  duration: number;
  isActive: boolean;
};

function Editor({
  service,
  currency,
  member: initialMember,
  back,
  title,
}: {
  service: Service | null;
  currency: string;
  member: boolean;
  back: string;
  title: string;
}) {
  const router = useRouter();
  const task = useSubmit(true);
  const [member, setMember] = useState(initialMember);
  const start: Form = {
    name: service?.name ?? "",
    description: service?.description ?? "",
    price: service
      ? String(service.priceMinor / 10 ** digits(service.currency))
      : "",
    currency,
    duration: service?.durationMinutes ?? 60,
    isActive: service?.isActive ?? true,
  };
  const [baseline, setBaseline] = useState(() => JSON.stringify(start));
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const dirty = JSON.stringify(form) !== baseline;
  const durations = DURATIONS.includes(form.duration)
    ? DURATIONS
    : [...DURATIONS, form.duration].sort((a, b) => a - b);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function priceMinor() {
    const places = digits(form.currency);
    const text = form.price.trim().replace(",", ".");
    const pattern = places
      ? new RegExp(`^\\d{1,9}(\\.\\d{1,${places}})?$`)
      : /^\d{1,9}$/;
    if (!pattern.test(text)) return null;
    const minor = Math.round(Number(text) * 10 ** places);
    return minor <= 100_000_000 ? minor : null;
  }

  async function save() {
    const found: typeof errors = {};
    if (!form.name.trim()) found.name = "Name the service.";
    else if (form.name.trim().length > 120)
      found.name = "Use 120 characters or fewer.";
    if (form.description.trim().length > 1000)
      found.description = "Use 1,000 characters or fewer.";
    const minor = priceMinor();
    if (minor === null)
      found.price =
        digits(form.currency) === 0
          ? "Enter the price as a whole number, like 95."
          : "Enter the price as a number, like 95 or 95.50.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`service-${first}`)?.focus();
      return;
    }
    await task.run(async () => {
      const fields = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        priceMinor: minor!,
        currency: form.currency,
        durationMinutes: form.duration,
      };
      if (service)
        await updateService(service.id, { ...fields, isActive: form.isActive });
      else await createService({ ...fields, world: FEED_WORLD });
      setBaseline(JSON.stringify(form));
      router.push(back);
    }, "We couldn’t save this service. Check the fields and try again.");
  }

  if (!member)
    return (
      <StudioScreen title={title} back={back} backLabel="Back to your menu">
        <div className={styles.notice}>
          <strong>Join the Hair World to take bookings</strong>
          <p>Hair is the World open for booking on StyleUp now.</p>
          <button
            type="button"
            className={styles.primary}
            disabled={task.pending}
            onClick={() =>
              void task.run(async () => {
                await joinWorld(FEED_WORLD);
                setMember(true);
              }, "We couldn’t add the Hair World. Try again.")
            }
          >
            Join the Hair World
          </button>
        </div>
        {task.error && <ErrorNote message={task.error} />}
      </StudioScreen>
    );

  return (
    <StudioScreen
      title={title}
      back={back}
      backLabel="Back to your menu"
      dirty={dirty}
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label="Service" id="service-name" error={errors.name}>
          <input
            {...described("service-name", errors.name)}
            value={form.name}
            onChange={(event) => set("name", event.currentTarget.value)}
            placeholder="Cut & gloss"
            maxLength={120}
          />
        </Field>
        <Field
          label="Description (optional)"
          id="service-description"
          error={errors.description}
        >
          <textarea
            {...described("service-description", errors.description)}
            value={form.description}
            onChange={(event) => set("description", event.currentTarget.value)}
            maxLength={1000}
            placeholder="What’s included"
          />
        </Field>
        <div className={styles.field}>
          <label htmlFor="service-price">Price</label>
          <div className={styles.priceField}>
            <select
              aria-label="Currency"
              value={form.currency}
              onChange={(event) => set("currency", event.currentTarget.value)}
            >
              {[...new Set([...CURRENCIES, form.currency])]
                .sort()
                .map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
            </select>
            <input
              {...described("service-price", errors.price)}
              value={form.price}
              onChange={(event) => set("price", event.currentTarget.value)}
              inputMode="decimal"
              placeholder="95"
              maxLength={13}
            />
          </div>
          {errors.price && (
            <small id="service-price-error" className={styles.fieldError}>
              {errors.price}
            </small>
          )}
        </div>
        <Field label="How long it takes" id="service-duration">
          <select
            id="service-duration"
            value={form.duration}
            onChange={(event) =>
              set("duration", Number(event.currentTarget.value))
            }
          >
            {durations.map((minutes) => (
              <option key={minutes} value={minutes}>
                {durationLabel(minutes)}
              </option>
            ))}
          </select>
        </Field>
        {service && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => set("isActive", event.currentTarget.checked)}
            />
            Show on my menu so clients can book it
          </label>
        )}
        <p className={styles.fieldHint}>
          Changes apply to new bookings. Booked appointments keep their price
          and time.
        </p>
        {task.error && <ErrorNote message={task.error} />}
        <div className={styles.footer}>
          <button className={styles.primary} disabled={task.pending}>
            {task.pending
              ? "Saving…"
              : service
                ? "Save service"
                : "Add service"}
          </button>
        </div>
      </form>
    </StudioScreen>
  );
}
