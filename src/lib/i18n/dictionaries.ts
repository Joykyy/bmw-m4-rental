import "server-only";
import type { Locale } from "./config";
import en from "@/dictionaries/en.json";
import fr from "@/dictionaries/fr.json";

export type Dictionary = typeof en;

// French must stay structurally identical to English; this line fails type-checking if a key is missing.
const frTyped: Dictionary = fr;
const dictionaries: Record<Locale, Dictionary> = { en, fr: frTyped };

export async function getDictionary(locale: Locale): Promise<Dictionary> {
  return dictionaries[locale];
}
