import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { fr as frLocale, enCA } from "date-fns/locale";
import { intlLocale, TIMEZONE, type Locale } from "./i18n/config";

/** All money is stored as integer cents (CAD). */
export function formatMoney(cents: number, locale: Locale, opts: { decimals?: boolean } = {}) {
  const decimals = opts.decimals ?? cents % 100 !== 0;
  return new Intl.NumberFormat(intlLocale[locale], {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(cents / 100);
}

export function formatDateTime(iso: string | Date, locale: Locale, pattern = "PPP p") {
  const d = new TZDate(typeof iso === "string" ? new Date(iso) : iso, TIMEZONE);
  return format(d, pattern, { locale: locale === "fr" ? frLocale : enCA });
}

export function formatDate(iso: string | Date, locale: Locale) {
  return formatDateTime(iso, locale, "PPP");
}
