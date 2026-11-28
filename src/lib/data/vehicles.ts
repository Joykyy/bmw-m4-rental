import "server-only";
import { cache } from "react";
import { createSupabasePublic } from "@/lib/supabase/server";
import type { Vehicle } from "@/lib/types";
import { mapVehicle } from "./mappers";

/**
 * Launch configuration from the business brief, used only when Supabase is not
 * connected (local preview). Specs that the brief did not provide stay empty
 * and display as "to be confirmed"; nothing is invented.
 */
export const LAUNCH_VEHICLE: Vehicle = {
  id: "00000000-0000-0000-0000-000000000000",
  slug: "bmw-m4-competition",
  make: "BMW",
  model: "M4",
  trim: "Competition",
  year: null,
  transmission: { fr: "Automatique", en: "Automatic" },
  seats: null,
  fuelType: { fr: "", en: "" },
  mileageAllowanceKmPerDay: null,
  dailyRateCents: 45000,
  weeklyRateCents: null,
  monthlyRateCents: null,
  depositCents: 400000,
  minDays: 1,
  status: "available",
  headline: { fr: "La performance M, sans compromis.", en: "M performance, uncompromised." },
  description: { fr: "", en: "" },
  specs: [],
  features: [],
  images: [],
  isPublished: true,
};

const SELECT = "*, vehicle_images(id, public_url, alt_fr, alt_en, category, sort_order)";

export const getPublishedVehicles = cache(async (): Promise<Vehicle[]> => {
  const sb = createSupabasePublic();
  if (!sb) return [LAUNCH_VEHICLE];
  const { data, error } = await sb.from("vehicles").select(SELECT).eq("is_published", true).order("sort_order");
  if (error || !data) return [];
  return data.map(mapVehicle);
});

export const getVehicleBySlug = cache(async (slug: string): Promise<Vehicle | null> => {
  const sb = createSupabasePublic();
  if (!sb) return slug === LAUNCH_VEHICLE.slug ? LAUNCH_VEHICLE : null;
  const { data, error } = await sb.from("vehicles").select(SELECT).eq("slug", slug).eq("is_published", true).maybeSingle();
  if (error || !data) return null;
  return mapVehicle(data);
});

export async function getFeaturedVehicle(): Promise<Vehicle | null> {
  const all = await getPublishedVehicles();
  return all[0] ?? null;
}
