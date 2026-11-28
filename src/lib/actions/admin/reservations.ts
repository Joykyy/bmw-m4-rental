"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { createAgreementFor } from "@/lib/agreement-server";
import { notifyReservation } from "@/lib/email/notify";
import { getAllSettings } from "@/lib/data/admin-settings";
import { localToUtc } from "@/lib/availability";
import { pricingFromSettings } from "@/lib/pricing";
import { allApproved, docChecklist, requiredDocTypes } from "@/lib/verification";
import type { ReservationStatus } from "@/lib/types";

const id = z.uuid();
const reason = z.string().trim().min(3).max(2000);

async function load(db: Awaited<ReturnType<typeof staffContext>>["db"], reservationId: string) {
  const { data } = await db.from("reservations").select("*, vehicles(*), reservation_pricing(*)").eq("id", id.parse(reservationId)).single();
  return data;
}

function done(reservationId: string) {
  revalidatePath(`/[locale]/admin/reservations/${reservationId}`, "page");
  revalidatePath(`/[locale]/admin`, "layout");
}

/** Pre-flight checks shown in the UI and enforced on approval / pickup. */
export async function reservationReadiness(reservationId: string) {
  const { db } = await staffContext();
  const settings = await getAllSettings();
  const r = await load(db, reservationId);
  if (!r) return null;
  const [{ data: docs }, { data: payments }, { data: agreements }, { data: deposits }, { data: inspections }] = await Promise.all([
    db.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", r.customer_id),
    db.from("payments").select("status, kind, amount_cents, amount_refunded_cents").eq("reservation_id", r.id),
    db.from("rental_agreements").select("status").eq("reservation_id", r.id).neq("status", "void"),
    db.from("deposit_authorizations").select("status, capture_before").eq("reservation_id", r.id),
    db.from("vehicle_inspections").select("kind, completed_at").eq("reservation_id", r.id),
  ]);
  const checklist = docChecklist(requiredDocTypes(settings), docs ?? [], new Date(r.return_at));
  return {
    documentsApproved: allApproved(checklist),
    checklist,
    rentalPaid: (payments ?? []).some((p) => p.kind === "rental" && p.status === "succeeded"),
    agreementSigned: (agreements ?? []).some((a) => a.status === "signed"),
    depositAuthorized: (deposits ?? []).some((d) => d.status === "authorized"),
    depositCoversReturn: (deposits ?? []).some((d) => d.status === "authorized" && d.capture_before && new Date(d.capture_before).getTime() >= new Date(r.return_at).getTime() + settings.booking.inspectionBufferHours * 3600_000),
    pickupInspectionDone: (inspections ?? []).some((i) => i.kind === "pickup" && i.completed_at),
    returnInspectionDone: (inspections ?? []).some((i) => i.kind === "return" && i.completed_at),
  };
}

export async function approveReservation(reservationId: string, override?: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const settings = await getAllSettings();
    const r = await load(db, reservationId);
    if (!r) return { ok: false, error: "not_found" };
    if (!["pending_verification", "pending_approval", "requested"].includes(r.status)) return { ok: false, error: "invalid_status" };
    const ready = await reservationReadiness(r.id);
    if (!ready?.documentsApproved && !(override && override.trim().length >= 10)) return { ok: false, error: "documents_not_approved" };

    const due = new Date(Date.now() + settings.booking.paymentHoldHours * 3600_000).toISOString();
    if (r.status !== "pending_approval") {
      const { error } = await db.from("reservations").update({ status: "pending_approval" }).eq("id", r.id);
      if (error) return { ok: false, error: error.code === "23P01" ? "dates_unavailable" : "db_error" };
    }
    const { error } = await db.from("reservations").update({ status: "pending_payment", approved_at: new Date().toISOString(), approved_by: user.id, payment_due_at: due, hold_expires_at: due }).eq("id", r.id);
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "reservation.approve", "reservation", r.id, { override: override || null, payment_due_at: due });
    // Prepare the agreement for signature right away when an active template exists.
    const agreement = await createAgreementFor(db, r.id);
    if (agreement.ok) await audit(user, "agreement.generate", "reservation", r.id, { agreement_id: agreement.agreementId, missing: agreement.missing });
    await notifyReservation("reservation_approved", r.id, { idempotencyKey: `approved:${r.id}` });
    done(r.id);
    return { ok: true };
  });
}

export async function rejectReservation(reservationId: string, why: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const r = await load(db, reservationId);
    if (!r) return { ok: false, error: "not_found" };
    const msg = reason.safeParse(why);
    if (!msg.success) return { ok: false, error: "reason_required" };
    const { error } = await db.from("reservations").update({ status: "rejected", rejection_reason: msg.data }).eq("id", r.id);
    if (error) return { ok: false, error: "invalid_status" };
    await audit(user, "reservation.reject", "reservation", r.id, { reason: msg.data });
    await notifyReservation("reservation_rejected", r.id, { reason: msg.data, idempotencyKey: `rejected:${r.id}` });
    done(r.id);
    return { ok: true };
  });
}

/** Cancels the reservation. Refunds are a separate, explicit action (Payments). */
export async function cancelReservation(reservationId: string, why: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const r = await load(db, reservationId);
    if (!r) return { ok: false, error: "not_found" };
    const msg = reason.safeParse(why);
    if (!msg.success) return { ok: false, error: "reason_required" };
    const { data: liveDeposit } = await db.from("deposit_authorizations").select("id").eq("reservation_id", r.id).eq("status", "authorized").maybeSingle();
    if (liveDeposit) return { ok: false, error: "release_deposit_first" };
    const { error } = await db.from("reservations").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancellation_reason: msg.data }).eq("id", r.id);
    if (error) return { ok: false, error: "invalid_status" };
    await audit(user, "reservation.cancel", "reservation", r.id, { reason: msg.data });
    await notifyReservation("cancellation_confirmed", r.id, { idempotencyKey: `cancelled:${r.id}` });
    done(r.id);
    return { ok: true };
  });
}

const manualTransitions: Partial<Record<ReservationStatus, ReservationStatus[]>> = {
  confirmed: ["active", "disputed"],
  active: ["completed", "disputed"],
  completed: ["disputed"],
  disputed: ["completed"],
};

export async function setReservationStatus(reservationId: string, to: ReservationStatus, override?: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const r = await load(db, reservationId);
    if (!r) return { ok: false, error: "not_found" };
    if (!manualTransitions[r.status as ReservationStatus]?.includes(to)) return { ok: false, error: "invalid_status" };
    const ready = await reservationReadiness(r.id);
    const hasOverride = Boolean(override && override.trim().length >= 10);
    if (to === "active") {
      if (!ready?.rentalPaid || !ready.agreementSigned) return { ok: false, error: "payment_or_agreement_missing" };
      if ((!ready.depositAuthorized || !ready.pickupInspectionDone) && !hasOverride) return { ok: false, error: "deposit_or_inspection_missing" };
    }
    if (to === "completed" && !ready?.returnInspectionDone && !hasOverride) return { ok: false, error: "return_inspection_missing" };
    const patch: Record<string, unknown> = { status: to };
    if (to === "active") patch.actual_pickup_at = new Date().toISOString();
    if (to === "completed") patch.actual_return_at = r.actual_return_at ?? new Date().toISOString();
    const { error } = await db.from("reservations").update(patch).eq("id", r.id);
    if (error) return { ok: false, error: "db_error" };
    await audit(user, `reservation.status.${to}`, "reservation", r.id, { from: r.status, override: override || null });
    done(r.id);
    return { ok: true };
  });
}

/** Edit dates with full audit trail. Re-prices and re-checks availability (DB constraint). */
export async function editReservationDates(reservationId: string, input: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string; reprice: boolean; why: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const settings = await getAllSettings();
    const r = await load(db, reservationId);
    if (!r) return { ok: false, error: "not_found" };
    if (["completed", "cancelled", "rejected"].includes(r.status)) return { ok: false, error: "invalid_status" };
    const msg = reason.safeParse(input.why);
    if (!msg.success) return { ok: false, error: "reason_required" };
    const pickupAt = localToUtc(input.pickupDate, input.pickupTime);
    const returnAt = localToUtc(input.returnDate, input.returnTime);
    if (!pickupAt || !returnAt || returnAt <= pickupAt) return { ok: false, error: "invalid_dates" };
    const { data: paid } = await db.from("payments").select("id").eq("reservation_id", r.id).eq("status", "succeeded").limit(1);
    if (input.reprice && paid && paid.length) return { ok: false, error: "already_paid_adjust_manually" };

    const before = { pickup_at: r.pickup_at, return_at: r.return_at };
    const blockedUntil = new Date(returnAt.getTime() + settings.booking.turnaroundHours * 3600_000);
    const { error } = await db.from("reservations").update({ pickup_at: pickupAt.toISOString(), return_at: returnAt.toISOString(), blocked_until: blockedUntil.toISOString() }).eq("id", r.id);
    if (error) return { ok: false, error: error.code === "23P01" ? "dates_unavailable" : "db_error" };
    if (input.reprice) {
      const v = r.vehicles as { daily_rate_cents: number; weekly_rate_cents: number | null; monthly_rate_cents: number | null; deposit_cents: number };
      const p = pricingFromSettings(settings, { dailyRateCents: v.daily_rate_cents, weeklyRateCents: v.weekly_rate_cents, monthlyRateCents: v.monthly_rate_cents, depositCents: v.deposit_cents }, pickupAt, returnAt, r.add_on_codes ?? []);
      await db.from("reservation_pricing").update({ billable_days: p.billableDays, rental_subtotal_cents: p.rentalSubtotalCents, services_subtotal_cents: p.servicesSubtotalCents, discount_cents: p.discountCents, tax_total_cents: p.taxTotalCents, rental_total_cents: p.rentalTotalCents, deposit_cents: p.depositCents, breakdown: p, updated_at: new Date().toISOString() }).eq("reservation_id", r.id);
    }
    await audit(user, "reservation.edit_dates", "reservation", r.id, { before, after: { pickup_at: pickupAt, return_at: returnAt }, repriced: input.reprice, reason: msg.data });
    done(r.id);
    return { ok: true };
  });
}

export async function addInternalNote(entityType: "reservation" | "customer" | "incident" | "vehicle" | "document", entityId: string, body: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const text = z.string().trim().min(1).max(5000).safeParse(body);
    if (!text.success) return { ok: false, error: "invalid" };
    await db.from("internal_notes").insert({ entity_type: entityType, entity_id: id.parse(entityId), body: text.data, author_id: user.id });
    revalidatePath(`/[locale]/admin`, "layout");
    return { ok: true };
  });
}

export async function clearChangeRequest(reservationId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    await db.from("reservations").update({ modification_request: null, cancellation_requested_at: null }).eq("id", id.parse(reservationId));
    await audit(user, "reservation.change_request_handled", "reservation", reservationId, {});
    done(reservationId);
    return { ok: true };
  });
}
