import "server-only";
import { cache } from "react";
import { createSupabasePublic } from "@/lib/supabase/server";
import { defaultSettings, parseSettings, type Settings } from "@/lib/settings-schema";

/**
 * Public-safe settings. Sections are readable by anyone through RLS except
 * `compliance` and `private`, which are staff-only and therefore fall back to defaults here.
 */
export const getSettings = cache(async (): Promise<Settings> => {
  const sb = createSupabasePublic();
  if (!sb) return defaultSettings;
  const { data, error } = await sb.from("settings").select("key, value");
  if (error || !data) return defaultSettings;
  return parseSettings(data);
});
