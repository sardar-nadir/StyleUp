export const MINUTE = 60_000;
export const DAY = 1_440 * MINUTE;

type Window = { start: number; end: number };
type OffsetWindow = Window & { offset: number };
type LocalInterval = {
  locationId: string | null;
  startTime: string | null;
  endTime: string | null;
};
export type WeeklyHours = LocalInterval & { dayOfWeek: number };
export type DatedHours = LocalInterval & {
  date: string;
  type: "available" | "unavailable";
};

function merge(windows: Window[]) {
  const merged: Window[] = [];
  for (const window of windows.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && window.start <= last.end)
      last.end = Math.max(last.end, window.end);
    else merged.push({ ...window });
  }
  return merged;
}

function subtract(open: Window[], closed: Window[]) {
  const result: Window[] = [];
  let index = 0;
  for (const window of open) {
    let start = window.start;
    while (closed[index] && closed[index]!.end <= start) index++;
    let next = index;
    while (closed[next] && closed[next]!.start < window.end) {
      const block = closed[next]!;
      if (start < block.start) result.push({ start, end: block.start });
      start = Math.max(start, block.end);
      if (start >= window.end) break;
      next++;
    }
    index = next;
    if (start < window.end) result.push({ start, end: window.end });
  }
  return result;
}

function wallTime(value: string | null, fallback: number) {
  if (value === null) return fallback;
  const [hour = 0, minute = 0, second = 0] = value.split(":").map(Number);
  return (hour * 3600 + minute * 60 + second) * 1000;
}

/** Split instants into runs with a constant UTC offset. IANA transitions are well separated. */
export function offsetWindows(
  timezone: string,
  from: number,
  to: number,
): OffsetWindow[] {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  });
  const offsetAt = (instant: number) => {
    const zone = formatter
      .formatToParts(instant)
      .find(({ type }) => type === "timeZoneName")?.value;
    if (zone === "GMT") return 0;
    const match = /^GMT([+-])(\d\d):(\d\d)(?::(\d\d))?$/.exec(zone ?? "");
    if (!match) throw new Error("Unexpected time zone offset");
    return (
      (match[1] === "-" ? -1 : 1) *
      (Number(match[2]) * 3600 +
        Number(match[3]) * 60 +
        Number(match[4] ?? 0)) *
      1000
    );
  };
  if (to <= from) return [];
  const segments: OffsetWindow[] = [];
  let start = from;
  let offset = offsetAt(start);
  for (
    let probe = Math.min(start + 6 * 60 * MINUTE, to - 1);
    probe > start;
    probe = Math.min(probe + 6 * 60 * MINUTE, to - 1)
  ) {
    const atProbe = offsetAt(probe);
    if (atProbe !== offset) {
      let low = Math.max(start, probe - 6 * 60 * MINUTE);
      let high = probe;
      while (high - low > 1) {
        const mid = Math.floor((high + low) / 2);
        if (offsetAt(mid) === offset) low = mid;
        else high = mid;
      }
      segments.push({ start, end: high, offset });
      start = high;
      offset = atProbe;
    }
    if (probe === to - 1) break;
  }
  segments.push({ start, end: to, offset });
  return segments;
}

export function openWindows(
  offsets: OffsetWindow[],
  weekly: WeeklyHours[],
  exceptions: DatedHours[],
  busy: Window[],
  locationId: string,
) {
  const applies = (row: LocalInterval) =>
    row.locationId === null || row.locationId === locationId;
  const hours = weekly.filter(applies);
  if (!hours.length) return [];
  const dated = new Map<string, DatedHours[]>();
  for (const rule of exceptions.filter(applies)) {
    const entries = dated.get(rule.date) ?? [];
    entries.push(rule);
    dated.set(rule.date, entries);
  }
  const open: Window[] = [];
  const closed: Window[] = [...busy];
  // A wall interval can map to zero, one or two instant intervals near a clock change.
  for (const { start, end, offset } of offsets) {
    for (
      let day = Math.floor((start + offset) / DAY) * DAY;
      day < end + offset;
      day += DAY
    ) {
      const date = new Date(day);
      const weekday = date.getUTCDay() || 7;
      const add = (to: Window[], row: LocalInterval) => {
        const left = Math.max(start, day + wallTime(row.startTime, 0) - offset);
        const right = Math.min(end, day + wallTime(row.endTime, DAY) - offset);
        if (left < right) to.push({ start: left, end: right });
      };
      for (const hour of hours) if (hour.dayOfWeek === weekday) add(open, hour);
      for (const rule of dated.get(date.toISOString().slice(0, 10)) ?? []) {
        add(rule.type === "unavailable" ? closed : open, rule);
      }
    }
  }
  return subtract(merge(open), merge(closed));
}

export function slotsIn(
  open: Window[],
  offsets: OffsetWindow[],
  options: {
    from: number;
    to: number;
    duration: number;
    interval: number;
    limit: number;
  },
) {
  const { from, to, limit } = options;
  const duration = options.duration * MINUTE;
  const interval = options.interval * MINUTE;
  const slots: Window[] = [];
  for (const window of open) {
    for (const offset of offsets) {
      const left = Math.max(from, window.start, offset.start);
      const right = Math.min(to, window.end - duration + 1, offset.end);
      // The grid starts at each local midnight, including on repeated clock hours.
      let day = Math.floor((left + offset.offset) / DAY) * DAY;
      while (left < right && day - offset.offset < right) {
        const base = day - offset.offset;
        const end = Math.min(right, base + DAY);
        for (
          let start =
            base + Math.max(0, Math.ceil((left - base) / interval)) * interval;
          start < end;
          start += interval
        ) {
          slots.push({ start, end: start + duration });
          if (slots.length === limit) return slots;
        }
        day += DAY;
      }
    }
  }
  return slots;
}
