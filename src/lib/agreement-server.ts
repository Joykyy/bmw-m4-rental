import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAllSettings } from "@/lib/data/admin-settings";
import { agreementHash, buildAgreementVars, renderAgreement } from "@/lib/agreement";

export type CreateAgreementResult = { ok: true; agreementId: string; missing: string[] } | { ok: false; error: "no_active_template" | "not_found" | "already_signed" | "db_error" };

/**
 * Renders the active template for a reservation (French and English) and stores
 * the snapshot with its hash. Any unsigned live agreement is voided first.
 * Never touches a signed agreement: staff must void it explicitly.
 */
export async function createAgreementFor(db: SupabaseClient, reservationId: string): Promise<CreateAgreementResult> {
  const [{ data: tpl }, { data: r }, settings] = await Promise.all([
    db.from("agreement_templates").select("*").eq("name", "standard").eq("is_active", true).maybeSingle(),
    db.from("reservations").select("id, reference, pickup_at, return_at, vehicle_id, vehicles(make, model, trim, year, mileage_km_per_day), customers(*), reservation_pricing(billable_days, rental_total_cents, deposit_cents)").eq("id", reservationId).single(),
    getAllSettings(),
  ]);
  if (!tpl) return { ok: false, error: "no_active_template" };
  if (!r) return { ok: false, error: "not_found" };
  const { data: live } = await db.from("rental_agreements").select("id, status").eq("reservation_id", r.id).neq("status", "void");
  if ((live ?? []).some((a) => a.status === "signed")) return { ok: false, error: "already_signed" };
  const { data: registration } = await db.from("vehicle_registrations").select("vin, plate").eq("vehicle_id", r.vehicle_id).maybeSingle();
  const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T;
  const pricing = one<{ billable_days: number; rental_total_cents: number; deposit_cents: number }>(r.reservation_pricing);
  const base = {
    reference: r.reference,
    pickupAt: r.pickup_at,
    returnAt: r.return_at,
    billableDays: pricing?.billable_days ?? 0,
    rentalTotalCents: pricing?.rental_total_cents ?? 0,
    depositCents: pricing?.deposit_cents ?? 0,
    vehicle: one<Parameters<typeof buildAgreementVars>[2]["vehicle"]>(r.vehicles),
    registration,
    customer: one<Parameters<typeof buildAgreementVars>[2]["customer"]>(r.customers),
  };
  const fr = renderAgreement(tpl.body_fr, buildAgreementVars("fr", settings, base));
  const en = renderAgreement(tpl.body_en, buildAgreementVars("en", settings, base));
  if ((live ?? []).length) await db.from("rental_agreements").update({ status: "void" }).in("id", live!.map((a) => a.id));
  const { data: created, error } = await db
    .from("rental_agreements")
    .insert({
      reservation_id: r.id,
      template_id: tpl.id,
      template_version: tpl.version,
      rendered_fr: fr.text,
      rendered_en: en.text,
      content_hash: agreementHash(fr.text, en.text),
      status: "sent",
      legal_reviewed_template: tpl.legal_reviewed,
    })
    .select("id")
    .single();
  if (error || !created) return { ok: false, error: "db_error" };
  return { ok: true, agreementId: created.id, missing: [...new Set([...fr.missing, ...en.missing])] };
}
