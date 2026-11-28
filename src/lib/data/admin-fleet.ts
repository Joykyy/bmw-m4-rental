import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { mapVehicle } from "./mappers";
import type { Vehicle } from "@/lib/types";

const SELECT = "*, vehicle_images(id, public_url, alt_fr, alt_en, category, sort_order)";

export async function adminListVehicles(): Promise<Vehicle[]> {
  const db = createSupabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("vehicles").select(SELECT).order("sort_order");
  return (data ?? []).map(mapVehicle);
}

export async function adminGetVehicle(id: string): Promise<Vehicle | null> {
  const db = createSupabaseAdmin();
  if (!db || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await db.from("vehicles").select(SELECT).eq("id", id).maybeSingle();
  return data ? mapVehicle(data) : null;
}
