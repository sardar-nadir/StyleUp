"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { useRemote } from "@/components/booking/booking-shared";
import { formatLocalTime, zoneName } from "@/components/booking/booking-time";

import {
  getLocations,
  getStudio,
  getWorkingHours,
  replaceWorkingHours,
  type Interval,
  type Location,
} from "./studio-api";
import {
  ErrorNote,
  nextSetup,
  StudioScreen,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const ALL = "all";

/** One opening: local "HH:MM" times; an end of "00:00" means midnight. */
type Span = { start: string; end: string };
/** Scope ("all" or a location ID) → ISO weekday (1–7) → openings. */
type Week = Record<string, Record<number, Span[]>>;

const minutes = (time: string, end = false) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const value = h * 60 + m;
  return end && value === 0 ? 24 * 60 : value;
};

function weekFrom(intervals: Interval[]): Week {
  const week: Week = {};
  for (const item of intervals) {
    const scope = item.locationId ?? ALL;
    ((week[scope] ??= {})[item.dayOfWeek] ??= []).push({
      start: item.startTime.slice(0, 5),
      end: item.endTime.startsWith("24:00")
        ? "00:00"
        : item.endTime.slice(0, 5),
    });
  }
  for (const days of Object.values(week))
    for (const spans of Object.values(days))
      spans.sort((a, b) => minutes(a.start) - minutes(b.start));
  return week;
}

function intervalsFrom(week: Week, active: Set<string>): Interval[] {
  return Object.entries(week).flatMap(([scope, days]) =>
    // Hours of paused locations are left out, as the API asks.
    scope !== ALL && !active.has(scope)
      ? []
      : Object.entries(days).flatMap(([day, spans]) =>
          spans.map((span) => ({
            locationId: scope === ALL ? null : scope,
            dayOfWeek: Number(day),
            startTime: span.start,
            endTime: span.end === "00:00" ? "24:00" : span.end,
          })),
        ),
  );
}

const overlaps = (a: Span, b: Span) =>
  minutes(a.start) < minutes(b.end, true) &&
  minutes(b.start) < minutes(a.end, true);

/** Problems the server would refuse, per scope and day, in words. */
function problems(week: Week, labels: Map<string, string>) {
  const found: Record<string, string> = {};
  for (const [scope, days] of Object.entries(week))
    for (const [day, spans] of Object.entries(days)) {
      const key = `${scope}:${day}`;
      const name = DAYS[Number(day) - 1];
      if (spans.some((span) => !span.start || !span.end))
        found[key] = `Enter a start and end time for ${name}.`;
      else if (
        spans.some((span) => minutes(span.start) >= minutes(span.end, true))
      )
        found[key] =
          `On ${name}, each closing time must be after the opening time.`;
      else if (
        spans.some((span, i) =>
          spans.slice(i + 1).some((other) => overlaps(span, other)),
        )
      )
        found[key] = `The hours on ${name} overlap. Join them or change one.`;
      else if (scope !== ALL) {
        const shared = week[ALL]?.[Number(day)] ?? [];
        if (spans.some((span) => shared.some((other) => overlaps(span, other))))
          found[key] =
            `On ${name}, ${labels.get(scope) ?? "this location"} overlaps your hours for all locations.`;
      }
    }
  return found;
}

async function loadHours(signal: AbortSignal) {
  const [hours, locations] = await Promise.all([
    getWorkingHours(signal),
    getLocations(signal),
  ]);
  return { ...hours, locations: locations.filter((item) => item.isActive) };
}

/** Your week: open or close each day and set its hours, per location if needed. */
export function StudioHours() {
  const setup = useSetupMode();
  const [state, retry] = useRemote(
    "hours",
    loadHours,
    "We couldn’t load your hours.",
  );
  if (state.status === "ready") return <Hours {...state.data} setup={setup} />;
  return (
    <StudioScreen title="Your week" setup={setup ? "hours" : undefined}>
      {state.status === "loading" ? (
        <Loading label="Loading your hours…" />
      ) : (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find them."
          }
          retry={retry}
        />
      )}
    </StudioScreen>
  );
}

function Hours({
  timezone,
  intervals,
  locations,
  setup,
}: {
  timezone: string;
  intervals: Interval[];
  locations: Location[];
  setup: boolean;
}) {
  const router = useRouter();
  const task = useSubmit(true);
  const [week, setWeek] = useState(() => weekFrom(intervals));
  const [saved, setSaved] = useState(() => JSON.stringify(weekFrom(intervals)));
  const [scope, setScope] = useState(ALL);
  const [open, setOpen] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lastHours = useRef<Span[]>([{ start: "09:00", end: "18:00" }]);
  const labels = new Map(locations.map((item) => [item.id, item.label]));
  const active = new Set(locations.map((item) => item.id));
  const dirty = JSON.stringify(week) !== saved;
  const days = week[scope] ?? {};

  const all = Object.values(week).flatMap((byDay) =>
    Object.values(byDay).flat(),
  );
  const from = Math.min(6 * 60, ...all.map((span) => minutes(span.start)));
  const to = Math.max(22 * 60, ...all.map((span) => minutes(span.end, true)));

  function setDay(day: number, spans: Span[] | null) {
    setWeek((current) => {
      const next = { ...current, [scope]: { ...(current[scope] ?? {}) } };
      if (spans === null || !spans.length) delete next[scope]![day];
      else {
        next[scope]![day] = spans;
        lastHours.current = spans;
      }
      return next;
    });
    setErrors({});
    task.setStatus("");
  }

  async function save() {
    const found = problems(week, labels);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      const [where, day] = first.split(":");
      setScope(where!);
      setOpen(Number(day));
      return;
    }
    await task.run(async () => {
      const result = await replaceWorkingHours(intervalsFrom(week, active));
      const next = weekFrom(result.intervals);
      setSaved(JSON.stringify(next));
      setWeek(next);
      if (setup) {
        router.push(nextSetup("hours"));
      } else {
        // Hours can be saved even when the page is hidden or visibility cannot be checked.
        const profile = await getStudio().catch(() => null);
        task.setStatus(
          profile?.isPublic === false
            ? "Hours saved. Your page is still hidden from clients."
            : "Hours saved.",
        );
      }
    }, "We couldn’t save your hours. Check for overlapping times and try again.");
  }

  return (
    <StudioScreen
      title="Your week"
      setup={setup ? "hours" : undefined}
      dirty={dirty}
      lede={
        <>
          Times are in {zoneName(timezone)} ({timezone.replaceAll("_", " ")}).
          {!setup && (
            <>
              {" "}
              <Link href="/studio/details">Change time zone</Link>
            </>
          )}
        </>
      }
    >
      {locations.length > 1 && (
        <fieldset className={styles.fieldset} style={{ marginTop: 18 }}>
          <legend>Hours for</legend>
          <div className={styles.chips}>
            {[{ id: ALL, label: "All locations" }, ...locations].map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.chip}
                aria-pressed={scope === item.id}
                onClick={() => {
                  setScope(item.id);
                  setOpen(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className={styles.fieldHint}>
            {scope === ALL
              ? "These hours apply at every location."
              : `Extra hours only at ${labels.get(scope)}, on top of your hours for all locations.`}
          </p>
        </fieldset>
      )}

      <ul className={styles.week}>
        {DAYS.map((name, index) => {
          const day = index + 1;
          const spans = days[day] ?? [];
          const error = errors[`${scope}:${day}`];
          const panel = `day-${day}-hours`;
          return (
            <li key={name} className={styles.weekDay}>
              <button
                type="button"
                className={styles.dayToggle}
                aria-expanded={open === day}
                aria-controls={panel}
                onClick={() => setOpen(open === day ? null : day)}
              >
                <span className={styles.dayName}>{name.slice(0, 3)}</span>
                <span className={styles.track} aria-hidden="true">
                  {spans.map((span) => (
                    <span
                      key={span.start + span.end}
                      style={{
                        left: `${((minutes(span.start) - from) / (to - from)) * 100}%`,
                        width: `${((minutes(span.end, true) - minutes(span.start)) / (to - from)) * 100}%`,
                      }}
                    />
                  ))}
                </span>
                <span className={styles.dayTimes}>
                  <span className="sr-only">{name}: </span>
                  {spans.length
                    ? spans
                        .map(
                          (span) =>
                            `${formatLocalTime(span.start)}–${formatLocalTime(span.end)}`,
                        )
                        .join(", ")
                    : "Closed"}
                </span>
              </button>
              {error && open !== day && (
                <p className={styles.dayError} role="alert">
                  {error}
                </p>
              )}
              {open === day && (
                <div id={panel} className={styles.dayEditor}>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={spans.length > 0}
                      onChange={(event) =>
                        setDay(
                          day,
                          event.currentTarget.checked
                            ? lastHours.current.map((span) => ({ ...span }))
                            : null,
                        )
                      }
                    />
                    Open on {name}
                  </label>
                  {spans.map((span, i) => (
                    <div key={i} className={styles.interval}>
                      <label className={styles.field}>
                        Opens
                        <input
                          type="time"
                          step={900}
                          value={span.start}
                          onChange={(event) =>
                            setDay(
                              day,
                              spans.map((item, j) =>
                                j === i
                                  ? {
                                      ...item,
                                      start: event.currentTarget.value,
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Closes
                        <input
                          type="time"
                          step={900}
                          value={span.end}
                          aria-describedby={
                            span.end === "00:00"
                              ? `${panel}-midnight`
                              : undefined
                          }
                          onChange={(event) =>
                            setDay(
                              day,
                              spans.map((item, j) =>
                                j === i
                                  ? { ...item, end: event.currentTarget.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className={styles.intervalRemove}
                        aria-label={`Remove ${formatLocalTime(span.start)} to ${formatLocalTime(span.end)} on ${name}`}
                        onClick={() =>
                          setDay(
                            day,
                            spans.filter((_, j) => j !== i),
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {spans.some((span) => span.end === "00:00") && (
                    <p id={`${panel}-midnight`} className={styles.fieldHint}>
                      12:00 AM closes at midnight at the end of the day.
                    </p>
                  )}
                  {spans.length > 0 && (
                    <button
                      type="button"
                      className={styles.quiet}
                      onClick={() => {
                        const last = spans[spans.length - 1]!;
                        const start = Math.min(
                          minutes(last.end, true) + 60,
                          23 * 60,
                        );
                        const clock = (value: number) =>
                          `${String(Math.floor(value / 60) % 24).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
                        setDay(day, [
                          ...spans,
                          {
                            start: clock(start),
                            end: clock(Math.min(start + 120, 24 * 60)),
                          },
                        ]);
                      }}
                    >
                      Add more hours on {name}
                    </button>
                  )}
                  {error && (
                    <p className={styles.dayError} role="alert">
                      {error}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>Tap a day to open or close it.</p>
      {task.error && <ErrorNote message={task.error} />}
      <div className={styles.hoursActions}>
        <p className={styles.status} role="status">
          {task.status}
        </p>
        <button
          type="button"
          className={styles.primary}
          disabled={task.pending}
          onClick={() => void save()}
        >
          {task.pending
            ? "Saving…"
            : setup
              ? "Save and continue"
              : "Save hours"}
        </button>
      </div>
    </StudioScreen>
  );
}
