import type { Locale } from "./config";
/** Inline bilingual helper for admin screens: tr(locale)("Français", "English"). */
export const tr = (locale: Locale) => (fr: string, en: string) => (locale === "fr" ? fr : en);
