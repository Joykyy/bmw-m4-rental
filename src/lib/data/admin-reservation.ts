import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";

/** Everything the admin reservation screen needs, in parallel. Staff-only. */
export async function loadReservationDetail(id: string) {
  const db = createSupabaseAdmin();
  if (!db || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data: r } = await db.from("reservations").select("*, vehicles(id, make, model, trim, slug), customers(*), reservation_pricing(*)").eq("id", id).maybeSingle();
  if (!r) return null;
  const [events, payments, refunds, deposits, captures, agreements, inspections, incidents, notifications, notes, auditRows] = await Promise.all([
    db.from("reservation_events").select("*").eq("reservation_id", id).order("created_at"),
    db.from("payments").select("*").eq("reservation_id", id).order("created_at"),
    db.from("refunds").select("*, payments!inner(reservation_id)").eq("payments.reservation_id", id).order("created_at"),
    db.from("deposit_authorizations").select("*").eq("reservation_id", id).order("created_at"),
    db.from("deposit_captures").select("*, deposit_authorizations!inner(reservation_id)").eq("deposit_authorizations.reservation_id", id),
    db.from("rental_agreements").select("*, signatures(*)").eq("reservation_id", id).order("created_at"),
    db.from("vehicle_inspections").select("id, kind, completed_at, odometer_km, fuel_eighths").eq("reservation_id", id),
    db.from("incidents").select("id, reference, type, status, proposed_charge_cents, charged_cents, basis_confirmed_at, renter_notified_at").eq("reservation_id", id),
    db.from("notifications").select("template, status, created_at, error").eq("reservation_id", id).order("created_at", { ascending: false }).limit(30),
    db.from("internal_notes").select("id, body, created_at, profiles(full_name)").eq("entity_type", "reservation").eq("entity_id", id).order("created_at", { ascending: false }),
    db.from("audit_logs").select("action, actor_email, created_at, details").eq("entity_type", "reservation").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;
  return {
    r,
    vehicle: one(r.vehicles),
    customer: one(r.customers),
    pricing: one(r.reservation_pricing),
    events: events.data ?? [],
    payments: payments.data ?? [],
    refunds: refunds.data ?? [],
    deposits: deposits.data ?? [],
    captures: captures.data ?? [],
    agreements: agreements.data ?? [],
    inspections: inspections.data ?? [],
    incidents: incidents.data ?? [],
    notifications: notifications.data ?? [],
    notes: notes.data ?? [],
    audit: auditRows.data ?? [],
  };
}
export type ReservationDetail = NonNullable<Awaited<ReturnType<typeof loadReservationDetail>>>;
