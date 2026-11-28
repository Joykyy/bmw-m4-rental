import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { audit } from "@/lib/audit";
import { notifyReservation } from "@/lib/email/notify";

/**
 * Reconciliation from Stripe's own records. The webhook and the admin
 * "refresh from Stripe" button both call these, so the database only ever
 * reflects what Stripe confirms. Every function is idempotent.
 */

const chargeOf = (pi: Stripe.PaymentIntent | null) => (pi && typeof pi.latest_charge === "object" ? (pi.latest_charge as Stripe.Charge | null) : null);

async function retrievePi(stripe: Stripe, id: string) {
  return stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] });
}

// ─── Rental payments ────────────────────────────────────────────────────
export async function syncRentalPayment(db: SupabaseClient, paymentId: string): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  const { data: p } = await db.from("payments").select("*").eq("id", paymentId).single();
  if (!p) return null;
  let piId: string | null = p.stripe_payment_intent_id;
  let sessionStatus: Stripe.Checkout.Session.Status | null = null;
  if (p.stripe_checkout_session_id) {
    const s = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
    sessionStatus = s.status;
    piId ??= typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;
  }
  const pi = piId ? await retrievePi(stripe, piId) : null;
  const charge = chargeOf(pi);

  let status: string = p.status;
  if (pi?.status === "succeeded") status = charge && charge.amount_refunded > 0 ? (charge.amount_refunded >= charge.amount ? "refunded" : "partially_refunded") : "succeeded";
  // A declined attempt leaves Checkout open for another try, so "failed" is only final once the session is over.
  else if (pi?.status === "canceled" || (sessionStatus === "expired" && pi?.status !== "processing")) status = pi?.last_payment_error ? "failed" : "cancelled";

  const update = {
    stripe_payment_intent_id: piId,
    stripe_charge_id: charge?.id ?? p.stripe_charge_id,
    status,
    amount_refunded_cents: charge?.amount_refunded ?? p.amount_refunded_cents,
    receipt_url: charge?.receipt_url ?? p.receipt_url,
    failure_message: pi?.last_payment_error?.message?.slice(0, 500) ?? null,
    paid_at: pi?.status === "succeeded" ? (p.paid_at ?? new Date((charge?.created ?? pi.created) * 1000).toISOString()) : p.paid_at,
  };
  await db.from("payments").update(update).eq("id", p.id);

  if (p.status !== status) {
    await audit(null, `payment.${status}`, "reservation", p.reservation_id, { payment_id: p.id, stripe_payment_intent_id: piId, source: "stripe" });
    if (status === "succeeded" && p.kind === "rental") await confirmAfterPayment(db, p.reservation_id, p.id, p.amount_cents);
    if (status === "succeeded" && p.kind === "incident_charge" && p.incident_id) {
      const { data: inc } = await db.from("incidents").select("charged_cents").eq("id", p.incident_id).single();
      await db.from("incidents").update({ status: "charge_successful", charged_cents: (inc?.charged_cents ?? 0) + p.amount_cents }).eq("id", p.incident_id);
      await audit(null, "incident.paid", "incident", p.incident_id, { payment_id: p.id, amount_cents: p.amount_cents, source: "stripe" });
      await notifyReservation("payment_succeeded", p.reservation_id, { amountCents: p.amount_cents, idempotencyKey: `payment_succeeded:${p.id}` });
    }
    if (status === "failed") await notifyReservation("payment_failed", p.reservation_id, { idempotencyKey: `payment_failed:${p.id}` });
  }
  await syncRefunds(db, p.id, charge);
  return status;
}

async function confirmAfterPayment(db: SupabaseClient, reservationId: string, paymentId: string, amountCents: number) {
  const { data: r } = await db.from("reservations").select("status").eq("id", reservationId).single();
  if (r?.status === "pending_payment") {
    const { error } = await db.from("reservations").update({ status: "confirmed", hold_expires_at: null }).eq("id", reservationId).eq("status", "pending_payment");
    if (!error) await audit(null, "reservation.confirmed_by_payment", "reservation", reservationId, { payment_id: paymentId });
  } else if (r && !["confirmed", "active", "completed"].includes(r.status)) {
    // Paid after the hold expired or the request was cancelled: flagged on the admin overview for staff to decide (usually refund). Never silently re-confirm.
    await audit(null, "payment.received_for_inactive_reservation", "reservation", reservationId, { payment_id: paymentId, reservation_status: r.status });
  }
  await notifyReservation("payment_succeeded", reservationId, { amountCents, idempotencyKey: `payment_succeeded:${paymentId}` });
}

/** Mirrors refund status from Stripe onto our refund rows (matched by Stripe refund id or our idempotency metadata). */
export async function syncRefunds(db: SupabaseClient, paymentId: string, charge?: Stripe.Charge | null) {
  const stripe = getStripe();
  if (!stripe) return;
  const { data: rows } = await db.from("refunds").select("*").eq("payment_id", paymentId);
  if (!rows?.length) return;
  const { data: p } = await db.from("payments").select("reservation_id, stripe_payment_intent_id").eq("id", paymentId).single();
  if (!p?.stripe_payment_intent_id) return;
  const list = await stripe.refunds.list({ payment_intent: p.stripe_payment_intent_id, limit: 100 });
  for (const row of rows) {
    const rf = list.data.find((x) => x.id === row.stripe_refund_id || x.metadata?.refund_row_id === row.id);
    if (!rf) continue;
    const status = rf.status === "succeeded" ? "succeeded" : rf.status === "failed" ? "failed" : rf.status === "canceled" ? "canceled" : rf.status === "requires_action" ? "requires_action" : "pending";
    if (status !== row.status || rf.id !== row.stripe_refund_id) {
      await db.from("refunds").update({ stripe_refund_id: rf.id, status, failure_reason: rf.failure_reason ?? null }).eq("id", row.id);
      await audit(null, `refund.${status}`, "reservation", p.reservation_id, { refund_id: row.id, stripe_refund_id: rf.id, amount_cents: rf.amount, source: "stripe" });
      if (status === "succeeded") await notifyReservation("refund_issued", p.reservation_id, { amountCents: rf.amount, reason: row.reason, idempotencyKey: `refund:${row.id}` });
    }
  }
  if (charge === undefined) {
    const pi = await retrievePi(stripe, p.stripe_payment_intent_id);
    charge = chargeOf(pi);
  }
  if (charge) {
    const status = charge.amount_refunded <= 0 ? "succeeded" : charge.amount_refunded >= charge.amount ? "refunded" : "partially_refunded";
    await db.from("payments").update({ amount_refunded_cents: charge.amount_refunded, status }).eq("id", paymentId).in("status", ["succeeded", "partially_refunded", "refunded"]);
  }
}

// ─── Deposit holds ──────────────────────────────────────────────────────
export async function syncDeposit(db: SupabaseClient, depositId: string): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  const { data: d } = await db.from("deposit_authorizations").select("*").eq("id", depositId).single();
  if (!d) return null;
  let piId: string | null = d.stripe_payment_intent_id;
  let sessionStatus: Stripe.Checkout.Session.Status | null = null;
  if (d.stripe_checkout_session_id) {
    const s = await stripe.checkout.sessions.retrieve(d.stripe_checkout_session_id);
    sessionStatus = s.status;
    piId ??= typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;
  }
  const pi = piId ? await retrievePi(stripe, piId) : null;
  const charge = chargeOf(pi);
  const card = charge?.payment_method_details?.card;

  let status: string = d.status;
  const patch: Record<string, unknown> = { stripe_payment_intent_id: piId, stripe_charge_id: charge?.id ?? d.stripe_charge_id };
  if (pi?.status === "requires_capture") {
    status = "authorized";
    patch.amount_authorized_cents = pi.amount_capturable;
    patch.authorized_at = d.authorized_at ?? new Date((charge?.created ?? pi.created) * 1000).toISOString();
    patch.capture_before = card?.capture_before ? new Date(card.capture_before * 1000).toISOString() : null;
    patch.extended_authorization = card?.extended_authorization?.status === "enabled";
  } else if (pi?.status === "succeeded") {
    const captured = pi.amount_received;
    status = captured >= (d.amount_authorized_cents || pi.amount) ? "fully_captured" : "partially_captured";
    patch.amount_captured_cents = captured;
    patch.captured_at = d.captured_at ?? new Date().toISOString();
  } else if (pi?.status === "canceled") {
    // "automatic" = Stripe cancelled it because the authorization window ran out.
    status = pi.cancellation_reason === "automatic" ? "expired" : d.status === "pending_authorization" ? "authorization_failed" : "released";
    if (status === "released") patch.released_at = d.released_at ?? new Date().toISOString();
  } else if (sessionStatus === "expired" && d.status === "pending_authorization") {
    status = "authorization_failed";
    patch.failure_message = pi?.last_payment_error?.message?.slice(0, 500) ?? "checkout_expired";
  }
  patch.status = status;
  await db.from("deposit_authorizations").update(patch).eq("id", d.id);

  if (d.status !== status) {
    await audit(null, `deposit.${status}`, "reservation", d.reservation_id, { deposit_id: d.id, stripe_payment_intent_id: piId, capture_before: patch.capture_before ?? d.capture_before, source: "stripe" });
    const amount = (patch.amount_authorized_cents as number | undefined) ?? d.amount_authorized_cents ?? d.amount_requested_cents;
    if (status === "authorized") await notifyReservation("deposit_authorized", d.reservation_id, { amountCents: amount, idempotencyKey: `deposit_authorized:${d.id}` });
    if (status === "authorization_failed" && pi?.last_payment_error) await notifyReservation("deposit_failed", d.reservation_id, { idempotencyKey: `deposit_failed:${d.id}` });
    if (status === "released") await notifyReservation("deposit_released", d.reservation_id, { amountCents: amount, idempotencyKey: `deposit_released:${d.id}` });
  }
  return status;
}
