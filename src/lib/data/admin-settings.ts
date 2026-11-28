import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { defaultSettings, parseSettings, type Settings } from "@/lib/settings-schema";

/** Full settings including staff-only sections. Call only after a staff check. */
export async function getAllSettings(): Promise<Settings> {
  const db = createSupabaseAdmin();
  if (!db) return defaultSettings;
  const { data } = await db.from("settings").select("key, value");
  return parseSettings(data ?? []);
}
