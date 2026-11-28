"use server";

import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getSettings } from "@/lib/data/settings";
import { getVehicleBySlug } from "@/lib/data/vehicles";
import { localToUtc, validateRentalDates, type DateRuleError } from "@/lib/availability";
import { pricingFromSettings } from "@/lib/pricing";
import { allApproved, checkEligibility, docChecklist, requiredDocTypes, type EligibilityIssue } from "@/lib/verification";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { notifyReservation } from "@/lib/email/notify";

const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined));

const schema = z.object({
  locale: z.enum(["fr", "en"]),
  vehicleSlug: z.string().min(1).max(80),
  pickupDate: z.string(), pickupTime: z.string(), returnDate: z.string(), returnTime: z.string(),
  addOns: z.array(z.string().max(40)).max(20),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(40),
  dateOfBirth: optionalDate,
  addressLine: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  province: z.string().trim().max(60).optional(),
  postalCode: z.string().trim().max(20).optional(),
  licenceNumber: z.string().trim().min(4).max(40),
  licenceCountry: z.string().trim().length(2),
  licenceProvince: z.string().trim().max(60).optional(),
  licenceIssuedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  licenceExpiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  additionalDrivers: z.array(z.object({ name: z.string().trim().min(2).max(120), licenceNumber: z.string().trim().max(40) })).max(3),
  notes: z.string().trim().max(2000).optional(),
  acceptRequirements: z.literal(true),
  acceptAccuracy: z.literal(true),
  acceptPrivacy: z.literal(true),
});

export type ReservationRequestResult =
  | { ok: true; reservationId: string }
  | { ok: false; error: "unauthenticated" | "closed" | "invalid" | "unavailable" | "rate_limited" | "not_configured" | "server"; fields?: string[]; dateErrors?: DateRuleError[]; eligibility?: EligibilityIssue[] };

export async function requestReservation(input: z.input<typeof schema>): Promise<ReservationRequestResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const rl = await rateLimit(`reserve:${user.id}:${await clientIp()}`, 5, 3600);
  if (!rl.ok) return { ok: false, error: "rate_limited" };

  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid", fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] };
  const v = parsed.data;
  const [settings, vehicle] = await Promise.all([getSettings(), getVehicleBySlug(v.vehicleSlug)]);
  if (!settings.booking.bookingsEnabled) return { ok: false, error: "closed" };
  if (!vehicle) return { ok: false, error: "invalid", fields: ["vehicleSlug"] };

  const e = settings.eligibility;
  const missing: string[] = [];
  if (e.requireDateOfBirth && !v.dateOfBirth) missing.push("dateOfBirth");
  if (e.requireAddress && (!v.addressLine || !v.city || !v.postalCode)) missing.push("addressLine");
  if (!e.additionalDriversAllowed && v.additionalDrivers.length > 0) missing.push("additionalDrivers");
  if (missing.length) return { ok: false, error: "invalid", fields: missing };

  const pickupAt = localToUtc(v.pickupDate, v.pickupTime);
  const returnAt = localToUtc(v.returnDate, v.returnTime);
  const dateErrors = validateRentalDates(pickupAt, returnAt, settings.booking, vehicle.minDays);
  if (dateErrors.length) return { ok: false, error: "invalid", dateErrors };

  const eligibility = checkEligibility(settings, v, pickupAt!, returnAt!);
  if (eligibility.length) return { ok: false, error: "invalid", eligibility };

  const db = createSupabaseAdmin();
  if (!db) return { ok: false, error: "not_configured" };
  const { data: customer } = await db.from("customers").select("id").eq("profile_id", user.id).single();
  if (!customer) return { ok: false, error: "server" };

  // Only store what the rental needs (Law 25: collect the minimum).
  await db.from("customers").update({
    full_name: v.fullName,
    phone: v.phone,
    date_of_birth: e.requireDateOfBirth ? v.dateOfBirth : null,
    address_line: e.requireAddress ? v.addressLine : null,
    city: e.requireAddress ? v.city : null,
    province: e.requireAddress ? v.province : null,
    postal_code: e.requireAddress ? v.postalCode : null,
    licence_number: v.licenceNumber,
    licence_country: v.licenceCountry,
    licence_province: v.licenceProvince || null,
    licence_issued_on: v.licenceIssuedOn,
    licence_expires_on: v.licenceExpiresOn,
  }).eq("id", customer.id);

  const pricing = pricingFromSettings(settings, vehicle, pickupAt!, returnAt!, v.addOns);
  const { data: docs } = await db.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", customer.id);
  const verified = allApproved(docChecklist(requiredDocTypes(settings), docs ?? [], returnAt!));
  const blockedUntil = new Date(returnAt!.getTime() + settings.booking.turnaroundHours * 3600_000);

  const { data: reservation, error } = await db
    .from("reservations")
    .insert({
      vehicle_id: vehicle.id,
      customer_id: customer.id,
      status: verified ? "pending_approval" : "pending_verification",
      pickup_at: pickupAt!.toISOString(),
      return_at: returnAt!.toISOString(),
      blocked_until: blockedUntil.toISOString(),
      hold_expires_at: new Date(Date.now() + settings.booking.verificationHoldHours * 3600_000).toISOString(),
      locale: v.locale,
      add_on_codes: pricing.serviceLines.map((l) => l.code),
      additional_drivers: v.additionalDrivers,
      customer_notes: v.notes || null,
    })
    .select("id, reference")
    .single();
  if (error || !reservation) {
    // 23P01 = exclusion violation: someone else holds these dates (or maintenance).
    return { ok: false, error: error?.code === "23P01" ? "unavailable" : "server" };
  }

  await db.from("reservation_pricing").insert({
    reservation_id: reservation.id,
    billable_days: pricing.billableDays,
    rental_subtotal_cents: pricing.rentalSubtotalCents,
    services_subtotal_cents: pricing.servicesSubtotalCents,
    discount_cents: pricing.discountCents,
    tax_total_cents: pricing.taxTotalCents,
    rental_total_cents: pricing.rentalTotalCents,
    deposit_cents: pricing.depositCents,
    breakdown: pricing,
  });
  await db.from("reservation_events").insert({ reservation_id: reservation.id, to_status: verified ? "pending_approval" : "pending_verification", actor_id: user.id, note: "request submitted" });
  await audit(user, "reservation.request", "reservation", reservation.id, { reference: reservation.reference, total: pricing.rentalTotalCents });
  await Promise.all([
    notifyReservation("reservation_received", reservation.id, { idempotencyKey: `received:${reservation.id}` }),
    notifyReservation("admin_new_request", reservation.id, { toAdmin: true, idempotencyKey: `admin_new:${reservation.id}` }),
  ]);
  return { ok: true, reservationId: reservation.id };
}

/** Customer asks to cancel or modify. Staff decide; nothing changes automatically. */
export async function requestChange(reservationId: string, kind: "cancel" | "modify", message: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const msg = z.string().trim().min(kind === "modify" ? 5 : 0).max(2000).safeParse(message);
  if (!msg.success) return { ok: false, error: "invalid" };
  const db = createSupabaseAdmin();
  if (!db) return { ok: false, error: "not_configured" };
  const { data: r } = await db.from("reservations").select("id, status, customer_id, customers!inner(profile_id)").eq("id", reservationId).single();
  const owner = r && (Array.isArray(r.customers) ? r.customers[0] : r.customers) as { profile_id: string } | null;
  if (!r || owner?.profile_id !== user.id) return { ok: false, error: "not_found" };
  if (["completed", "cancelled", "rejected"].includes(r.status)) return { ok: false, error: "closed" };

  // A request that has not been paid can be withdrawn immediately by the renter.
  if (kind === "cancel" && ["requested", "pending_verification", "pending_approval"].includes(r.status)) {
    await db.from("reservations").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancellation_reason: msg.data || "Withdrawn by renter" }).eq("id", r.id);
    await audit(user, "reservation.withdrawn", "reservation", r.id, {});
    await notifyReservation("cancellation_confirmed", r.id, { idempotencyKey: `cancelled:${r.id}` });
    return { ok: true };
  }
  const patch = kind === "cancel" ? { cancellation_requested_at: new Date().toISOString(), cancellation_reason: msg.data || null } : { modification_request: msg.data };
  await db.from("reservations").update(patch).eq("id", r.id);
  await audit(user, kind === "cancel" ? "reservation.cancel_requested" : "reservation.modify_requested", "reservation", r.id, { message: msg.data });
  return { ok: true };
}
