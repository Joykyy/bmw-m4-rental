"use server";

import { z } from "zod";
import { localToUtc, validateRentalDates, type DateRuleError } from "@/lib/availability";
import { getSettings } from "@/lib/data/settings";
import { getVehicleBySlug } from "@/lib/data/vehicles";
import { pricingFromSettings, type PricingBreakdown } from "@/lib/pricing";
import { createSupabasePublic } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const input = z.object({
  vehicleSlug: z.string().min(1).max(80),
  pickupDate: z.string(),
  pickupTime: z.string(),
  returnDate: z.string(),
  returnTime: z.string(),
});

export type AvailabilityResult =
  | { status: "invalid"; errors: DateRuleError[] }
  | { status: "unavailable" }
  | { status: "available" | "not_configured" | "closed"; pricing: PricingBreakdown }
  | { status: "error" | "rate_limited" };

/** Authoritative server-side check. The DB function applies the same rules as the exclusion constraint. */
export async function checkAvailability(raw: z.input<typeof input>): Promise<AvailabilityResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { status: "invalid", errors: ["invalid_date"] };
  const rl = await rateLimit(`avail:${await clientIp()}`, 30, 60);
  if (!rl.ok) return { status: "rate_limited" };

  const { vehicleSlug, pickupDate, pickupTime, returnDate, returnTime } = parsed.data;
  const [settings, vehicle] = await Promise.all([getSettings(), getVehicleBySlug(vehicleSlug)]);
  if (!vehicle) return { status: "error" };

  const pickupAt = localToUtc(pickupDate, pickupTime);
  const returnAt = localToUtc(returnDate, returnTime);
  const errors = validateRentalDates(pickupAt, returnAt, settings.booking, vehicle.minDays);
  if (errors.length) return { status: "invalid", errors };

  const pricing = pricingFromSettings(settings, vehicle, pickupAt!, returnAt!);
  const sb = createSupabasePublic();
  if (!sb) return { status: "not_configured", pricing };

  const { data, error } = await sb.rpc("is_vehicle_available", {
    p_vehicle_id: vehicle.id,
    p_start: pickupAt!.toISOString(),
    p_end: returnAt!.toISOString(),
  });
  if (error) return { status: "error" };
  if (!data) return { status: "unavailable" };
  return { status: settings.booking.bookingsEnabled ? "available" : "closed", pricing };
}
