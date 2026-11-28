"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { getStripe } from "@/lib/stripe";
import { syncDeposit, syncRefunds, syncRentalPayment } from "@/lib/stripe-sync";
import { notifyReservation } from "@/lib/email/notify";

const id = z.uuid();
const reason = z.string().trim().min(10).max(1000);

function done(reservationId: string) {
  revalidatePath(`/[locale]/admin/reservations/${reservationId}`, "page");
  revalidatePath(`/[locale]/admin`, "layout");
}

/** Pulls the current state from Stripe (in case a webhook was missed). */
export async function refreshFromStripe(kind: "payment" | "deposit", rowId: string): Promise<ActionResult<{ status: string | null }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    if (!getStripe()) return { ok: false, error: "stripe_not_configured" };
    const table = kind === "payment" ? "payments" : "deposit_authorizations";
    const { data: row } = await db.from(table).select("reservation_id").eq("id", id.parse(rowId)).single();
    if (!row) return { ok: false, error: "not_found" };
    const status = kind === "payment" ? await syncRentalPayment(db, rowId) : await syncDeposit(db, rowId);
    await audit(user, `${kind}.refresh_from_stripe`, "reservation", row.reservation_id, { row_id: rowId, status });
    done(row.reservation_id);
    return { ok: true, data: { status } };
  });
}

/**
 * Full or partial refund of a succeeded payment. The refund row is created
 * first with a unique idempotency key, so a double click or retry can never
 * refund twice. The UI only says "refunded" once Stripe reports success.
 */
export async function refundPayment(paymentId: string, amountCents: number, why: string, idempotencyKey: string): Promise<ActionResult<{ status: string }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const stripe = getStripe();
    if (!stripe) return { ok: false, error: "stripe_not_configured" };
    const r = reason.safeParse(why);
    if (!r.success) return { ok: false, error: "reason_required" };
    const key = z.uuid().parse(idempotencyKey);
    const amount = z.number().int().positive().safeParse(amountCents);
    if (!amount.success) return { ok: false, error: "invalid_amount" };
    const { data: p } = await db.from("payments").select("*").eq("id", id.parse(paymentId)).single();
    if (!p || !p.stripe_payment_intent_id) return { ok: false, error: "not_found" };
    if (!["succeeded", "partially_refunded"].includes(p.status)) return { ok: false, error: "not_refundable" };

    const { data: existing } = await db.from("refunds").select("id, status, amount_cents, stripe_refund_id").eq("payment_id", p.id);
    const inFlight = (existing ?? []).filter((x) => ["pending", "requires_action", "succeeded"].includes(x.status)).reduce((s, x) => s + x.amount_cents, 0);
    const refundable = p.amount_cents - Math.max(inFlight, p.amount_refunded_cents);
    if (amount.data > refundable) return { ok: false, error: "exceeds_refundable" };

    const { data: row, error } = await db.from("refunds").insert({ payment_id: p.id, amount_cents: amount.data, reason: r.data, status: "pending", idempotency_key: key, requested_by: user.id }).select("id").single();
    if (error?.code === "23505") return { ok: false, error: "duplicate_request" };
    if (error || !row) return { ok: false, error: "db_error" };
    await audit(user, "refund.requested", "reservation", p.reservation_id, { refund_id: row.id, payment_id: p.id, amount_cents: amount.data, reason: r.data });
    try {
      const rf = await stripe.refunds.create(
        { payment_intent: p.stripe_payment_intent_id, amount: amount.data, reason: "requested_by_customer", metadata: { refund_row_id: row.id, reservation_id: p.reservation_id } },
        { idempotencyKey: `refund:${key}` },
      );
      await db.from("refunds").update({ stripe_refund_id: rf.id }).eq("id", row.id);
      await syncRefunds(db, p.id);
      const { data: after } = await db.from("refunds").select("status").eq("id", row.id).single();
      done(p.reservation_id);
      return { ok: true, data: { status: after?.status ?? "pending" } };
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 300) : "stripe_error";
      await db.from("refunds").update({ status: "failed", failure_reason: msg }).eq("id", row.id);
      await audit(user, "refund.failed", "reservation", p.reservation_id, { refund_id: row.id, error: msg });
      done(p.reservation_id);
      return { ok: false, error: "stripe_error" };
    }
  });
}

/** Releases the hold by cancelling the PaymentIntent. Only marked released once Stripe confirms. */
export async function releaseDeposit(depositId: string, why: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const stripe = getStripe();
    if (!stripe) return { ok: false, error: "stripe_not_configured" };
    const r = reason.safeParse(why);
    if (!r.success) return { ok: false, error: "reason_required" };
    const { data: d } = await db.from("deposit_authorizations").select("*").eq("id", id.parse(depositId)).single();
    if (!d || !d.stripe_payment_intent_id) return { ok: false, error: "not_found" };
    if (d.status !== "authorized") return { ok: false, error: "not_authorized" };
    try {
      const pi = await stripe.paymentIntents.cancel(d.stripe_payment_intent_id, { cancellation_reason: "requested_by_customer" }, { idempotencyKey: `release:${d.id}` });
      await audit(user, "deposit.release_requested", "reservation", d.reservation_id, { deposit_id: d.id, reason: r.data, stripe_status: pi.status });
      await syncDeposit(db, d.id);
      done(d.reservation_id);
      return pi.status === "canceled" ? { ok: true } : { ok: false, error: "stripe_not_confirmed" };
    } catch (e) {
      console.error("release failed", e);
      return { ok: false, error: "stripe_error" };
    }
  });
}

/**
 * Captures part (or all) of the deposit for one documented incident.
 * Safeguards: the incident must be approved for charge with its basis
 * confirmed and the renter notified; the amount cannot exceed the incident's
 * proposed charge or the authorized amount; staff type an explicit
 * confirmation; only one capture per hold (the remainder is released by
 * Stripe automatically). Nothing is marked captured until Stripe confirms.
 */
export async function captureDeposit(depositId: string, input: { incidentId: string; amountCents: number; confirmation: string; idempotencyKey: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const stripe = getStripe();
    if (!stripe) return { ok: false, error: "stripe_not_configured" };
    const key = z.uuid().parse(input.idempotencyKey);
    const amount = z.number().int().positive().safeParse(input.amountCents);
    if (!amount.success) return { ok: false, error: "invalid_amount" };
    const { data: d } = await db.from("deposit_authorizations").select("*").eq("id", id.parse(depositId)).single();
    if (!d || !d.stripe_payment_intent_id) return { ok: false, error: "not_found" };
    if (d.status !== "authorized") return { ok: false, error: "not_authorized" };
    if (d.capture_before && new Date(d.capture_before) < new Date()) return { ok: false, error: "authorization_expired" };
    if (amount.data > d.amount_authorized_cents) return { ok: false, error: "exceeds_authorized" };

    const { data: inc } = await db.from("incidents").select("*").eq("id", id.parse(input.incidentId)).single();
    if (!inc || inc.reservation_id !== d.reservation_id) return { ok: false, error: "incident_not_found" };
    if (inc.status !== "approved_for_charge" || !inc.basis_confirmed_at || !inc.renter_notified_at) return { ok: false, error: "incident_not_ready" };
    if (inc.proposed_charge_cents == null || amount.data > inc.proposed_charge_cents - inc.charged_cents) return { ok: false, error: "exceeds_incident" };

    const expected = `CAPTURE ${(amount.data / 100).toFixed(2)}`;
    if (input.confirmation.trim().toUpperCase() !== expected) return { ok: false, error: "confirmation_mismatch" };

    const { data: cap, error } = await db.from("deposit_captures").insert({
      deposit_id: d.id, incident_id: inc.id, amount_cents: amount.data, status: "pending", idempotency_key: key, confirmed_by: user.id,
      confirmation_text: `${expected} · ${inc.reference} · ${user.email}`,
    }).select("id").single();
    if (error?.code === "23505") return { ok: false, error: "already_captured" };
    if (error || !cap) return { ok: false, error: "db_error" };
    await db.from("incidents").update({ status: "charge_submitted" }).eq("id", inc.id);
    await audit(user, "deposit.capture_requested", "reservation", d.reservation_id, { deposit_id: d.id, incident_id: inc.id, amount_cents: amount.data });
    try {
      const pi = await stripe.paymentIntents.capture(d.stripe_payment_intent_id, { amount_to_capture: amount.data, metadata: { incident_id: inc.id, capture_id: cap.id } }, { idempotencyKey: `capture:${key}` });
      if (pi.status !== "succeeded") throw new Error(`unexpected status ${pi.status}`);
      await db.from("deposit_captures").update({ status: "succeeded" }).eq("id", cap.id);
      await db.from("incidents").update({ status: "charge_successful", charged_cents: inc.charged_cents + pi.amount_received }).eq("id", inc.id);
      await syncDeposit(db, d.id);
      await audit(user, "deposit.captured", "reservation", d.reservation_id, { deposit_id: d.id, incident_id: inc.id, amount_cents: pi.amount_received, stripe_payment_intent_id: pi.id });
      await notifyReservation("deposit_captured", d.reservation_id, { amountCents: pi.amount_received, reason: `${inc.reference}: ${inc.description.slice(0, 200)}`, idempotencyKey: `deposit_captured:${cap.id}` });
      done(d.reservation_id);
      return { ok: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 300) : "stripe_error";
      await db.from("deposit_captures").update({ status: "failed", failure_message: msg }).eq("id", cap.id);
      await db.from("incidents").update({ status: "charge_failed" }).eq("id", inc.id);
      await audit(user, "deposit.capture_failed", "reservation", d.reservation_id, { deposit_id: d.id, incident_id: inc.id, error: msg });
      done(d.reservation_id);
      return { ok: false, error: "stripe_error" };
    }
  });
}
