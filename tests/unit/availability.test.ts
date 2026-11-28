import { describe, expect, it } from "vitest";
import { localToUtc, overlapsBusy, validateRentalDates } from "@/lib/availability";
import { defaultSettings } from "@/lib/settings-schema";

const booking = defaultSettings.booking;
const now = new Date("2026-12-01T12:00:00Z");

describe("localToUtc", () => {
  it("converts Montreal local time (EST, UTC-5) to UTC", () => {
    expect(localToUtc("2026-12-05", "10:00")?.toISOString()).toBe("2026-12-05T15:00:00.000Z");
  });
  it("handles daylight time (EDT, UTC-4)", () => {
    expect(localToUtc("2026-07-05", "10:00")?.toISOString()).toBe("2026-07-05T14:00:00.000Z");
  });
  it("rejects impossible dates and bad input", () => {
    expect(localToUtc("2026-02-31", "10:00")).toBeNull();
    expect(localToUtc("2026-12-05", "25:00")).toBeNull();
    expect(localToUtc("bad", "10:00")).toBeNull();
  });
});

describe("validateRentalDates", () => {
  const ok = (d: string, tm: string) => localToUtc(d, tm);
  it("accepts a valid range", () => {
    expect(validateRentalDates(ok("2026-12-05", "10:00"), ok("2026-12-08", "10:00"), booking, 1, now)).toEqual([]);
  });
  it("rejects return before pickup", () => {
    expect(validateRentalDates(ok("2026-12-08", "10:00"), ok("2026-12-05", "10:00"), booking, 1, now)).toEqual(["return_before_pickup"]);
  });
  it("enforces lead time", () => {
    expect(validateRentalDates(ok("2026-12-01", "15:00"), ok("2026-12-03", "15:00"), booking, 1, now)).toContain("lead_time");
  });
  it("enforces min and max duration", () => {
    expect(validateRentalDates(ok("2026-12-05", "10:00"), ok("2026-12-06", "10:00"), booking, 2, now)).toContain("too_short");
    expect(validateRentalDates(ok("2026-12-05", "10:00"), ok("2027-01-20", "10:00"), booking, 1, now)).toContain("too_long");
  });
  it("enforces opening hours", () => {
    expect(validateRentalDates(ok("2026-12-05", "06:00"), ok("2026-12-08", "10:00"), booking, 1, now)).toContain("outside_hours");
  });
  it("rejects missing dates", () => {
    expect(validateRentalDates(null, null, booking, 1, now)).toEqual(["invalid_date"]);
  });
});

describe("overlapsBusy", () => {
  const busy = [{ start: new Date("2026-12-10T15:00:00Z"), end: new Date("2026-12-12T15:00:00Z"), kind: "reservation" as const }];
  it("detects overlap", () => {
    expect(overlapsBusy(new Date("2026-12-11T15:00:00Z"), new Date("2026-12-13T15:00:00Z"), busy, 0)).toBe(true);
  });
  it("allows back-to-back without buffer", () => {
    expect(overlapsBusy(new Date("2026-12-12T15:00:00Z"), new Date("2026-12-13T15:00:00Z"), busy, 0)).toBe(false);
  });
  it("respects turnaround buffer", () => {
    expect(overlapsBusy(new Date("2026-12-12T17:00:00Z"), new Date("2026-12-13T15:00:00Z"), busy, 4)).toBe(true);
  });
});
