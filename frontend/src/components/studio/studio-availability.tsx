"use client";

import { useState } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import type { Slot } from "@/components/booking/booking-api";
import { request } from "@/lib/styleup-api";
import { useNow, useRemote } from "@/components/booking/booking-shared";
import {
  addDays,
  dayKey,
  formatDay,
  formatInZone,
  localDay,
  parseDayKey,
  zonedInstant,
  zoneName,
} from "@/components/booking/booking-time";

import {
  createException,
  deleteException,
  getExceptions,
  getLocations,
  getServices,
  getStudio,
  updateException,
  type Exception,
  type ExceptionFields,
  type Location,
  type Service,
  type StudioProfile,
} from "./studio-api";
import { described, ErrorNote, Field, StudioScreen } from "./studio-shell";
import styles from "./studio.module.css";

type Kind = "off" | "block" | "extra";
const KINDS: { value: Kind; label: string }[] = [
  { value: "off", label: "Day off" },
  { value: "block", label: "Block time" },
  { value: "extra", label: "Add hours" },
];

const kindOf = (item: Exception): Kind =>
  item.type === "available" ? "extra" : item.startTime ? "block" : "off";

async function loadAvailability(signal: AbortSignal, now: number) {
  const profile = await getStudio(signal);
  const today = dayKey(localDay(profile.timezone, now));
  const [exceptions, locations, services] = await Promise.all([
    getExceptions(today, signal),
    getLocations(signal),
    getServices(signal),
  ]);
  return {
    profile,
    today,
    exceptions: exceptions.items,
    locations: locations.filter((item) => item.isActive),
    services: services.items.filter((item) => item.isActive),
  };
}

/** Availability: days off, blocked time and extra hours on particular dates. */
export function StudioAvailability() {
  const now = useNow();
  const [state, retry] = useRemote(
    "availability",
    (signal) => loadAvailability(signal, now),
    "We couldn’t load your availability.",
  );
  return (
    <StudioScreen
      title="Availability"
      lede="Changes for particular dates. They take priority over your week."
    >
      {state.status === "loading" ? (
        <p className={styles.loading} role="status">
          Loading your availability…
        </p>
      ) : state.status === "ready" ? (
        <Changes {...state.data} />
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

function Changes({
  profile,
  today,
  exceptions: initial,
  locations,
  services,
}: {
  profile: StudioProfile;
  today: string;
  exceptions: Exception[];
  locations: Location[];
  services: Service[];
}) {
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<Exception | "new" | null>(null);
  const [version, setVersion] = useState(0);
  const task = useSubmit(true);
  const labels = new Map(locations.map((item) => [item.id, item.label]));
  const sorted = [...items].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.startTime ?? "").localeCompare(b.startTime ?? ""),
  );

  const describe = (item: Exception) => {
    const times =
      item.startTime && item.endTime
        ? `${item.startTime.slice(0, 5)}–${item.endTime.slice(0, 5)}`
        : "";
    const kind = kindOf(item);
    return kind === "off"
      ? "Day off"
      : kind === "block"
        ? `Closed ${times}`
        : `Extra hours ${times}`;
  };

  return (
    <>
      {sorted.length ? (
        <ul className={styles.changes}>
          {sorted.map((item) => {
            const day = parseDayKey(item.date)!;
            return (
              <li key={item.id} className={styles.change}>
                <span className={styles.changeDate} aria-hidden="true">
                  {day.day}
                  <small>{formatDay(day, { month: "short" })}</small>
                </span>
                <span className={styles.changeTitle}>{describe(item)}</span>
                <span className={styles.changeMeta}>
                  {formatDay(day, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                  {" · "}
                  {item.locationId
                    ? (labels.get(item.locationId) ?? "A paused location")
                    : "All locations"}
                  {item.reason && ` · ${item.reason}`}
                </span>
                {editing !== null &&
                editing !== "new" &&
                editing.id === item.id ? (
                  <span />
                ) : (
                  <span className={styles.changeActions}>
                    <button
                      type="button"
                      className={styles.quiet}
                      onClick={() => setEditing(item)}
                      aria-label={`Edit ${describe(item)} on ${item.date}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={styles.quiet}
                      data-tone="danger"
                      disabled={task.pending}
                      aria-label={`Remove ${describe(item)} on ${item.date}`}
                      onClick={() =>
                        void task.run(async () => {
                          await deleteException(item.id);
                          setItems((current) =>
                            current.filter((other) => other.id !== item.id),
                          );
                          setVersion((n) => n + 1);
                          task.setStatus(
                            "Change removed. Your usual week applies again.",
                          );
                        }, "We couldn’t remove this change. Try again.")
                      }
                    >
                      Remove
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.note}>
          No changes coming up. Your week applies every day.
        </p>
      )}
      <p className={styles.status} role="status">
        {task.status}
      </p>
      {task.error && <ErrorNote message={task.error} />}

      {editing ? (
        <div className={styles.notice}>
          <ChangeForm
            key={editing === "new" ? "new" : editing.id}
            profile={profile}
            today={today}
            locations={locations}
            initial={editing === "new" ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(saved, wasNew) => {
              setItems((current) => [
                ...current.filter((item) => item.id !== saved.id),
                saved,
              ]);
              setEditing(null);
              setVersion((n) => n + 1);
              task.setStatus(wasNew ? "Change added." : "Change saved.");
            }}
          />
        </div>
      ) : (
        <p className={styles.note}>
          <button
            type="button"
            className={styles.outline}
            onClick={() => setEditing("new")}
          >
            Add a change
          </button>
        </p>
      )}

      <Openings profile={profile} services={services} version={version} />
    </>
  );
}

function ChangeForm({
  profile,
  today,
  locations,
  initial,
  onSaved,
  onCancel,
}: {
  profile: StudioProfile;
  today: string;
  locations: Location[];
  initial: Exception | null;
  onSaved: (item: Exception, wasNew: boolean) => void;
  onCancel: () => void;
}) {
  const task = useSubmit(true);
  const [kind, setKind] = useState<Kind>(initial ? kindOf(initial) : "off");
  const [date, setDate] = useState(initial?.date ?? today);
  const [start, setStart] = useState(
    initial?.startTime?.slice(0, 5) ?? "12:00",
  );
  const [end, setEnd] = useState(
    initial?.endTime?.startsWith("24:00")
      ? "00:00"
      : (initial?.endTime?.slice(0, 5) ?? "14:00"),
  );
  const [scope, setScope] = useState(initial?.locationId ?? "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [errors, setErrors] = useState<{
    date?: string;
    time?: string;
    reason?: string;
  }>({});
  const timed = kind !== "off";

  async function save() {
    const found: typeof errors = {};
    const day = parseDayKey(date);
    if (!day) found.date = "Choose a date.";
    else if (date < today) found.date = "Choose today or a later date.";
    const startMinutes =
      Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5));
    const endMinutes =
      end === "00:00"
        ? 1440
        : Number(end.slice(0, 2)) * 60 + Number(end.slice(3, 5));
    if (timed && (!start || !end || startMinutes >= endMinutes))
      found.time = "The end time must be after the start time.";
    if (reason.trim().length > 200)
      found.reason = "Use 200 characters or fewer.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`change-${first}`)?.focus();
      return;
    }
    await task.run(async () => {
      const iso = (time: string) =>
        new Date(zonedInstant(profile.timezone, day!, time))
          .toISOString()
          .replace(/\.\d{3}Z$/, "Z");
      const fields: ExceptionFields = {
        locationId: scope || null,
        date,
        type: kind === "extra" ? "available" : "unavailable",
        startAt: timed ? iso(start) : null,
        endAt: timed ? iso(end === "00:00" ? "24:00" : end) : null,
        reason: reason.trim() || null,
      };
      onSaved(
        initial
          ? await updateException(initial.id, fields)
          : await createException(fields),
        !initial,
      );
    }, "We couldn’t save this change. It may clash with another change on that day.");
  }

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset className={styles.fieldset}>
        <legend>{initial ? "Edit change" : "Add a change"}</legend>
        <div className={styles.chips}>
          {KINDS.map((item) => (
            <label key={item.value} className={styles.chip}>
              <input
                type="radio"
                name="change-kind"
                value={item.value}
                checked={kind === item.value}
                onChange={() => setKind(item.value)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Date" id="change-date" error={errors.date}>
        <input
          {...described("change-date", errors.date)}
          type="date"
          min={today}
          max={dayKey(addDays(parseDayKey(today)!, 400))}
          value={date}
          onChange={(event) => setDate(event.currentTarget.value)}
        />
      </Field>
      {timed && (
        <div className={styles.pair}>
          <Field label="From" id="change-time" error={errors.time}>
            <input
              {...described("change-time", errors.time)}
              type="time"
              step={900}
              value={start}
              onChange={(event) => setStart(event.currentTarget.value)}
            />
          </Field>
          <Field
            label="Until"
            id="change-end"
            hint={end === "00:00" ? "00:00 means midnight." : undefined}
          >
            <input
              {...described(
                "change-end",
                undefined,
                end === "00:00" ? "hint" : undefined,
              )}
              type="time"
              step={900}
              value={end}
              onChange={(event) => setEnd(event.currentTarget.value)}
            />
          </Field>
        </div>
      )}
      {locations.length > 1 && (
        <Field label="Where" id="change-scope">
          <select
            id="change-scope"
            value={scope}
            onChange={(event) => setScope(event.currentTarget.value)}
          >
            <option value="">All locations</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field
        label="Note (only you see this)"
        id="change-reason"
        error={errors.reason}
      >
        <input
          {...described("change-reason", errors.reason)}
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value)}
          maxLength={200}
          placeholder="Training day"
        />
      </Field>
      <p className={styles.fieldHint}>
        Times are in {zoneName(profile.timezone)}. Booked appointments stay as
        they are.
      </p>
      {task.error && <ErrorNote message={task.error} />}
      <div className={styles.cropActions}>
        <button className={styles.primary} disabled={task.pending}>
          {task.pending ? "Saving…" : initial ? "Save change" : "Add change"}
        </button>
        <button type="button" className={styles.outline} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The next open times clients can book, straight from the booking engine. */
function Openings({
  profile,
  services,
  version,
}: {
  profile: StudioProfile;
  services: Service[];
  version: number;
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const service = services.find((item) => item.id === serviceId);
  const now = useNow();
  const [state] = useRemote<Slot[]>(
    profile.isPublic && service ? `${service.id}:${version}` : null,
    (signal) =>
      request<{ data: Slot[] }>(
        `/api/v1/professionals/${encodeURIComponent(profile.slug)}/services/${encodeURIComponent(service!.id)}/availability?${new URLSearchParams({ from: new Date(now).toISOString(), limit: "8" })}`,
        { signal },
      ).then(({ data }) => data),
    "We couldn’t load your open times.",
  );

  return (
    <section className={styles.section} aria-labelledby="openings-title">
      <h2 id="openings-title" className={styles.sectionTitle}>
        What clients see
      </h2>
      {!profile.isPublic ? (
        <p className={styles.note}>
          Open times show here once your page is live.
        </p>
      ) : !service ? (
        <p className={styles.note}>Add a service to see your open times.</p>
      ) : (
        <>
          {services.length > 1 && (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <label htmlFor="openings-service">Service</label>
              <select
                id="openings-service"
                value={serviceId}
                onChange={(event) => setServiceId(event.currentTarget.value)}
              >
                {services.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {state.status === "loading" ? (
            <p className={styles.loading} role="status">
              Checking open times…
            </p>
          ) : state.status === "ready" ? (
            state.data.length ? (
              <ul className={styles.openings}>
                {state.data.map((slot) => (
                  <li key={slot.startsAt + slot.locationId}>
                    <span>
                      {formatInZone(profile.timezone, slot.startsAt, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                    <strong>
                      {formatInZone(profile.timezone, slot.startsAt, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.note}>
                No open times for {service.name} in the next weeks. Check your
                week and the steps on your studio page.
              </p>
            )
          ) : (
            <p className={styles.note}>
              Open times aren’t available right now.
            </p>
          )}
        </>
      )}
    </section>
  );
}
