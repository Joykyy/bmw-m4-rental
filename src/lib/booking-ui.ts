import "server-only";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TIMEZONE } from "@/lib/i18n/config";
import { t } from "@/lib/i18n/interpolate";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Settings } from "@/lib/settings-schema";
import type { DateRuleError } from "@/lib/availability";

/** Half-hour slots between opening and closing time. */
export function timeOptions(booking: Settings["booking"]): string[] {
  const [oh, om] = booking.openingTime.split(":").map(Number);
  const [ch, cm] = booking.closingTime.split(":").map(Number);
  const out: string[] = [];
  for (let m = oh * 60 + om; m <= ch * 60 + cm; m += 30) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

export function todayLocal(): string {
  return format(new TZDate(new Date(), TIMEZONE), "yyyy-MM-dd");
}

export function dateErrorMessages(d: Dictionary, s: Settings, minDays = 1): Record<DateRuleError | "unavailable", string> {
  const e = d.dateErrors;
  return {
    invalid_date: e.invalid_date,
    return_before_pickup: e.return_before_pickup,
    lead_time: t(e.lead_time, { hours: s.booking.leadTimeHours }),
    too_far_ahead: t(e.too_far_ahead, { days: s.booking.maxAdvanceDays }),
    too_short: t(e.too_short, { days: Math.max(s.booking.minDays, minDays) }),
    too_long: t(e.too_long, { days: s.booking.maxDays }),
    outside_hours: t(e.outside_hours, { open: s.booking.openingTime, close: s.booking.closingTime }),
    unavailable: e.unavailable,
  };
}

export function searchProps(d: Dictionary, s: Settings, minDays = 1) {
  return {
    labels: { ...d.search, error: d.common.error },
    errorMessages: dateErrorMessages(d, s, minDays),
    breakdownLabels: d.booking,
    timeOptions: timeOptions(s.booking),
    todayLocal: todayLocal(),
  };
}
