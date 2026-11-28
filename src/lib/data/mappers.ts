import type { Vehicle, VehicleImage } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const bi = (fr: any, en: any) => ({ fr: fr ?? "", en: en ?? "" });

export function mapVehicle(row: any): Vehicle {
  const images: VehicleImage[] = (row.vehicle_images ?? [])
    .map((i: any) => ({ id: i.id, url: i.public_url, alt: bi(i.alt_fr, i.alt_en), category: i.category, sortOrder: i.sort_order }))
    .sort((a: VehicleImage, b: VehicleImage) => a.sortOrder - b.sortOrder);
  return {
    id: row.id,
    slug: row.slug,
    make: row.make,
    model: row.model,
    trim: row.trim ?? "",
    year: row.year,
    transmission: bi(row.transmission_fr, row.transmission_en),
    seats: row.seats,
    fuelType: bi(row.fuel_type_fr, row.fuel_type_en),
    mileageAllowanceKmPerDay: row.mileage_km_per_day,
    dailyRateCents: row.daily_rate_cents,
    weeklyRateCents: row.weekly_rate_cents,
    monthlyRateCents: row.monthly_rate_cents,
    depositCents: row.deposit_cents,
    minDays: row.min_days,
    status: row.status,
    headline: bi(row.headline_fr, row.headline_en),
    description: bi(row.description_fr, row.description_en),
    specs: row.specs ?? [],
    features: row.features ?? [],
    images,
    isPublished: row.is_published,
  };
}
