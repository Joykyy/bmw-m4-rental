// French is the default: the business operates in Quebec, where the Charter of
// the French language requires French to be available (see docs/LEGAL_REVIEW.md).
export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";
export const hasLocale = (value: string): value is Locale =>
  (locales as readonly string[]).includes(value);

export const intlLocale: Record<Locale, string> = { fr: "fr-CA", en: "en-CA" };
export const TIMEZONE = "America/Toronto";

/** Pick the right language from a bilingual DB pair, falling back to the other. */
export function pick(locale: Locale, fr?: string | null, en?: string | null): string {
  return (locale === "fr" ? fr || en : en || fr) ?? "";
}
