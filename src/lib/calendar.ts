import { TZDate } from "@date-fns/tz";
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { TIMEZONE } from "./i18n/config";

export type CalView = "month" | "week" | "day";

/** Visible range for a view, computed in Montreal time. Weeks start on Sunday (Canada). */
export function calendarRange(view: CalView, anchor: string) {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(anchor) ? new TZDate(`${anchor}T12:00:00`, TIMEZONE) : new TZDate(new Date(), TIMEZONE);
  if (view === "day") {
    const start = startOfDay(base);
    return { start, end: addDays(start, 1), days: [start], prev: addDays(base, -1), next: addDays(base, 1) };
  }
  if (view === "week") {
    const start = startOfWeek(base, { weekStartsOn: 0 });
    return { start, end: addDays(start, 7), days: Array.from({ length: 7 }, (_, i) => addDays(start, i)), prev: addWeeks(base, -1), next: addWeeks(base, 1) };
  }
  const gridStart = startOfWeek(startOfMonth(base), { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(base), { weekStartsOn: 0 });
  const days: Date[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  return { start: gridStart, end: addDays(startOfDay(gridEnd), 1), days, prev: addMonths(base, -1), next: addMonths(base, 1), month: base.getMonth() };
}

export const ymd = (d: Date) => format(new TZDate(d, TIMEZONE), "yyyy-MM-dd");

/** Does [start, end) touch the local calendar day? */
export function overlapsDay(start: Date, end: Date, day: Date) {
  const s = startOfDay(new TZDate(day, TIMEZONE));
  const e = addDays(s, 1);
  return start < e && end > s;
}
