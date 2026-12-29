/**
 * Calendar maths in the appointment's own time zone (the professional's).
 * Times are shown where the appointment happens, whatever the visitor's clock
 * says; the server's UTC instants stay the source of truth.
 */

export type LocalDay = { year: number; month: number; day: number };

const partsCache = new Map<string, Intl.DateTimeFormat>();
function parts(timeZone: string, instant: number) {
  let format = partsCache.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsCache.set(timeZone, format);
  }
  const values: Record<string, number> = {};
  for (const part of format.formatToParts(instant))
    if (part.type !== "literal") values[part.type] = Number(part.value);
  return values as Record<
    "year" | "month" | "day" | "hour" | "minute" | "second",
    number
  >;
}

/** The zone's offset from UTC at an instant, in milliseconds. */
function offset(timeZone: string, instant: number) {
  const p = parts(timeZone, instant);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

export function localDay(timeZone: string, instant: number): LocalDay {
  const { year, month, day } = parts(timeZone, instant);
  return { year, month, day };
}

export function localHour(timeZone: string, instant: number) {
  return parts(timeZone, instant).hour;
}

/** The first instant of a local calendar day in the zone. */
export function startOfDay(timeZone: string, { year, month, day }: LocalDay) {
  const wall = Date.UTC(year, month - 1, day);
  let guess = wall;
  for (let i = 0; i < 3; i++) guess = wall - offset(timeZone, guess);
  return guess;
}

/** The instant of a local wall-clock time ("09:30", or "24:00" for midnight after). */
export function zonedInstant(timeZone: string, day: LocalDay, time: string) {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const wall = Date.UTC(day.year, day.month - 1, day.day, hour, minute);
  let guess = wall;
  for (let i = 0; i < 3; i++) guess = wall - offset(timeZone, guess);
  return guess;
}

export function addDays({ year, month, day }: LocalDay, days: number) {
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function dayKey({ year, month, day }: LocalDay) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseDayKey(value: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return undefined;
  const day = { year: +match[1]!, month: +match[2]!, day: +match[3]! };
  return dayKey(addDays(day, 0)) === value ? day : undefined;
}

/** Formats a local day; noon UTC keeps the calendar date in any zone. */
export function formatDay(day: LocalDay, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(undefined, {
    ...options,
    timeZone: "UTC",
  }).format(Date.UTC(day.year, day.month - 1, day.day, 12));
}

/**
 * 24-hour clock times (09:00, 13:30), as the booking designs show them, or
 * 9:00 AM on a Look's page, where the next opening reads that way.
 */
export function formatTime(
  timeZone: string,
  instant: string | number,
  clock: "h23" | "h12" = "h23",
) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    hour: clock === "h12" ? "numeric" : "2-digit",
    minute: "2-digit",
    hourCycle: clock,
  }).format(new Date(instant));
}

export function formatInZone(
  timeZone: string,
  instant: string | number,
  options: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(undefined, {
    ...(options.hour ? { hourCycle: "h23" as const } : {}),
    ...options,
    timeZone,
  }).format(new Date(instant));
}

/** "New York time", from the zone's own city, for a note under the times. */
export function zoneName(timeZone: string) {
  const city = timeZone.split("/").pop()?.replaceAll("_", " ");
  return city ? `${city} time` : timeZone;
}

/** True when the visitor's clock is in another zone than the appointment. */
export function differentZone(timeZone: string, instant = Date.now()) {
  const visitor = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    visitor !== timeZone &&
    offset(visitor, instant) !== offset(timeZone, instant)
  );
}
