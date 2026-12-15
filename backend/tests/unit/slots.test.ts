import { describe, expect, it } from "vitest";
import {
  offsetWindows,
  openWindows,
  slotsIn,
  type DatedHours,
  type WeeklyHours,
} from "@/modules/availability/slots";

const utc = Date.parse;
const hours = (
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  locationId: string | null = null,
): WeeklyHours => ({ dayOfWeek, startTime, endTime, locationId });
const show = (rows: { start: number }[]) =>
  rows.map((x) => new Date(x.start).toISOString());

describe("dynamic slots", () => {
  it("applies closure over extra availability across scopes and checks the entire duration", () => {
    const start = utc("2030-01-07T09:00Z"),
      end = utc("2030-01-07T14:00Z");
    const zone = offsetWindows("UTC", start, end);
    const rules: DatedHours[] = [
      {
        date: "2030-01-07",
        locationId: "A",
        type: "available",
        startTime: "12:00:00",
        endTime: "13:00:00",
      },
      {
        date: "2030-01-07",
        locationId: null,
        type: "unavailable",
        startTime: "10:15:00",
        endTime: "10:45:00",
      },
      {
        date: "2030-01-07",
        locationId: "A",
        type: "unavailable",
        startTime: "12:30:00",
        endTime: "13:00:00",
      },
    ];
    const weekly = [
      hours(1, "09:00:00", "11:30:00"),
      hours(1, "13:00:00", "14:00:00", "B"),
    ];
    const busy = [
      { start: utc("2030-01-07T09:30Z"), end: utc("2030-01-07T10:00Z") },
    ];
    const options = {
      from: start,
      to: end,
      duration: 30,
      interval: 30,
      limit: 20,
    };
    expect(
      show(slotsIn(openWindows(zone, weekly, rules, busy, "A"), zone, options)),
    ).toEqual([
      "2030-01-07T09:00:00.000Z",
      "2030-01-07T11:00:00.000Z",
      "2030-01-07T12:00:00.000Z",
    ]);
    expect(
      show(slotsIn(openWindows(zone, weekly, rules, busy, "B"), zone, options)),
    ).toEqual([
      "2030-01-07T09:00:00.000Z",
      "2030-01-07T11:00:00.000Z",
      "2030-01-07T13:00:00.000Z",
      "2030-01-07T13:30:00.000Z",
    ]);
  });

  it("skips nonexistent starts and counts real minutes across spring-forward", () => {
    const from = utc("2026-03-08T05:00Z"),
      to = utc("2026-03-08T10:00Z");
    const zone = offsetWindows("America/New_York", from, to);
    const rows = slotsIn(
      openWindows(zone, [hours(7, "01:30:00", "03:30:00")], [], [], "A"),
      zone,
      { from, to, duration: 30, interval: 30, limit: 10 },
    );
    expect(show(rows)).toEqual([
      "2026-03-08T06:30:00.000Z",
      "2026-03-08T07:00:00.000Z",
    ]);
    expect(new Date(rows[0]!.end).toISOString()).toBe(
      "2026-03-08T07:00:00.000Z",
    );
  });

  it("keeps both occurrences of a repeated wall time distinct", () => {
    const from = utc("2026-11-01T04:00Z"),
      to = utc("2026-11-01T10:00Z");
    const zone = offsetWindows("America/New_York", from, to);
    expect(
      show(
        slotsIn(
          openWindows(zone, [hours(7, "01:15:00", "01:45:00")], [], [], "A"),
          zone,
          { from, to, duration: 30, interval: 15, limit: 10 },
        ),
      ),
    ).toEqual(["2026-11-01T05:15:00.000Z", "2026-11-01T06:15:00.000Z"]);
  });
});
