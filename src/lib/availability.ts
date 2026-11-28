import { TZDate } from "@date-fns/tz";
import { TIMEZONE } from "./i18n/config";
import type { Settings } from "./settings-schema";
import { billableDays } from "./pricing";

/**
 * Date-range rules shared by the client (instant feedback) and the server
 * (authoritative). The database exclusion constraint is the final guard
 * against double-booking.
 */

export type DateRuleError =
  | "invalid_date"
  | "return_before_pickup"
  | "lead_time"
  | "too_far_ahead"
  | "too_short"
  | "too_long"
  | "outside_hours";

/** Convert a local Montreal date ("2026-12-04") and time ("10:00") to a UTC Date. */
export function localToUtc(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, m, day] = [Number(d[1]), Number(d[2]) - 1, Number(d[3])];
  const [hh, mm] = [Number(t[1]), Number(t[2])];
  if (hh > 23 || mm > 59) return null;
  const local = new TZDate(y, m, day, hh, mm, 0, TIMEZONE);
  // Reject impossible dates like 2026-02-31 that roll over.
  if (local.getFullYear() !== y || local.getMonth() !== m || local.getDate() !== day) return null;
  return new Date(local.getTime());
}

function minutesOfDayLocal(at: Date): number {
  const z = new TZDate(at, TIMEZONE);
  return z.getHours() * 60 + z.getMinutes();
}

function hhmmToMinutes(v: string) {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
}

export function validateRentalDates(
  pickupAt: Date | null,
  returnAt: Date | null,
  booking: Settings["booking"],
  minDaysOverride?: number,
  now: Date = new Date(),
): DateRuleError[] {
  if (!pickupAt || !returnAt || isNaN(pickupAt.getTime()) || isNaN(returnAt.getTime())) return ["invalid_date"];
  const errors: DateRuleError[] = [];
  if (returnAt <= pickupAt) return ["return_before_pickup"];

  if (pickupAt.getTime() - now.getTime() < booking.leadTimeHours * 3600_000) errors.push("lead_time");
  if (pickupAt.getTime() - now.getTime() > booking.maxAdvanceDays * 86400_000) errors.push("too_far_ahead");

  const days = billableDays(pickupAt, returnAt, booking.gracePeriodMinutes);
  const minDays = Math.max(booking.minDays, minDaysOverride ?? 1);
  if (days < minDays) errors.push("too_short");
  if (days > booking.maxDays) errors.push("too_long");

  const open = hhmmToMinutes(booking.openingTime);
  const close = hhmmToMinutes(booking.closingTime);
  for (const at of [pickupAt, returnAt]) {
    const m = minutesOfDayLocal(at);
    if (m < open || m > close) {
      errors.push("outside_hours");
      break;
    }
  }
  return errors;
}

export interface BusyRange {
  start: Date;
  end: Date;
  kind: "reservation" | "maintenance";
}

/** True when [start, end) overlaps any busy range, with a turnaround buffer after each rental. */
export function overlapsBusy(start: Date, end: Date, busy: BusyRange[], turnaroundHours: number): boolean {
  const buffer = turnaroundHours * 3600_000;
  return busy.some((b) => {
    const bStart = b.start.getTime() - (b.kind === "reservation" ? buffer : 0);
    const bEnd = b.end.getTime() + (b.kind === "reservation" ? buffer : 0);
    return start.getTime() < bEnd && end.getTime() > bStart;
  });
}
