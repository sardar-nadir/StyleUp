import { ValidationError } from "@/shared/errors";

type CalendarRule = {
  date: string;
  locationId: string | null;
  startTime: string | null;
  endTime: string | null;
  type: "available" | "unavailable";
};

function localParts(instant: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return {
    date: [parts.year?.padStart(4, "0"), parts.month, parts.day].join("-"),
    time: [parts.hour, parts.minute, parts.second].join(":"),
  };
}

/** Convert explicit instants to the schema's local date and wall-clock interval. */
export function exceptionWallTimes(
  date: string,
  startAt: string,
  endAt: string,
  timezone: string,
) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const localStart = localParts(start, timezone);
  const localEnd = localParts(end, timezone);
  const nextDay = new Date(date + "T00:00:00Z");
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const endsAtMidnight =
    localEnd.date === nextDay.toISOString().split("T")[0] &&
    localEnd.time === "00:00:00";
  const endTime = endsAtMidnight ? "24:00:00" : localEnd.time;
  if (
    start >= end ||
    localStart.date !== date ||
    (!endsAtMidnight && localEnd.date !== date) ||
    localStart.time >= endTime
  ) {
    throw new ValidationError([
      {
        path: "endAt",
        message:
          "Use an increasing interval on the given date in your profile time zone",
      },
    ]);
  }
  return { startTime: localStart.time, endTime };
}

/** Unavailable overrides available across scopes. No match falls back to weekly hours. */
export function resolveAvailabilityOverride(
  rules: readonly CalendarRule[],
  date: string,
  locationId: string,
  time: string,
): CalendarRule["type"] | null {
  let available = false;
  for (const rule of rules) {
    if (
      rule.date !== date ||
      (rule.locationId !== null && rule.locationId !== locationId)
    )
      continue;
    if (
      rule.startTime !== null &&
      rule.endTime !== null &&
      (time < rule.startTime || time >= rule.endTime)
    )
      continue;
    if (rule.type === "unavailable") return "unavailable";
    available = true;
  }
  return available ? "available" : null;
}
