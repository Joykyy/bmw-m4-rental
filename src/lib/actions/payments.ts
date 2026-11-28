"use server";

import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { getStripe, statementSuffix } from "@/lib/stripe";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export type CheckoutResult = { ok: true; url: string } | { ok: false; error: string };

const HOUR = 3600_000;

async function ownReservation(reservationId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "unauthenticated" as const };
  const rl = await rateLimit(`checkout:${user.id}:${await clientIp()}`, 15, 3600);
  if (!rl.ok) return { error: "rate_limited" as const };
  const db = createSupabaseAdmin();
  const stripe = getStripe();
  if (!db || !stripe || !process.env.STRIPE_WEBHOOK_SECRET) return { error: "payments_not_configured" as const };
  const { data: r } = await db
    .from("reservations")
    .select("id, reference, status, locale, pickup_at, return_at, hold_expires_at, customer_id, customers!inner(profile_id, email, full_name), reservation_pricing(rental_total_cents, deposit_cents, billable_days), vehicles(make, model, trim)")
    .eq("id", z.uuid().parse(reservationId))
    .single();
  const c = r ? ((Array.isArray(r.customers) ? r.customers[0] : r.customers) as { profile_id: string; email: string; full_name: string | null }) : null;
  if (!r || !c || c.profile_id !== user.id) return { error: "not_found" as const };
  const pricing = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { rental_total_cents: number; deposit_cents: number; billable_days: number } | null;
  const vehicle = (Array.isArray(r.vehicles) ? r.vehicles[0] : r.vehicles) as { make: string; model: string; trim: string | null } | null;
  if (!pricing) return { error: "no_pricing" as const };
  return { user, db, stripe, r, c, pricing, vehicle };
}

/** Rental payment (captured immediately) through Stripe Checkout. Only after approval and signature. */
export async function startRentalCheckout(reservationId: string): Promise<CheckoutResult> {
  const ctx = await ownReservation(reservationId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  const { user, db, stripe, r, c, pricing, vehicle } = ctx;
  if (r.status !== "pending_payment") return { ok: false, error: "invalid_status" };
  const { data: agreement } = await db.from("rental_agreements").select("id").eq("reservation_id", r.id).eq("status", "signed").maybeSingle();
  if (!agreement) return { ok: false, error: "agreement_not_signed" };
  const { data: existing } = await db.from("payments").select("id, status, stripe_checkout_session_id, amount_cents").eq("reservation_id", r.id).eq("kind", "rental").in("status", ["pending", "succeeded"]);
  if (existing?.some((p) => p.status === "succeeded")) return { ok: false, error: "already_paid" };

  // Reuse an open session for the same amount instead of creating duplicates.
  for (const p of existing ?? []) {
    if (!p.stripe_checkout_session_id) continue;
    const s = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
    if (s.status === "open" && s.url && p.amount_cents === pricing.rental_total_cents) return { ok: true, url: s.url };
    if (s.status === "open") await stripe.checkout.sessions.expire(s.id);
    if (s.status !== "complete") await db.from("payments").update({ status: "cancelled" }).eq("id", p.id).eq("status", "pending");
  }

  // Checkout sessions last 30 minutes to 24 hours; never longer than the payment hold.
  const holdEnd = r.hold_expires_at ? new Date(r.hold_expires_at).getTime() : Date.now() + 24 * HOUR;
  const expiresAt = Math.min(holdEnd, Date.now() + 23.5 * HOUR);
  if (expiresAt - Date.now() < 31 * 60_000) return { ok: false, error: "payment_window_closed" };

  const { data: row, error } = await db.from("payments").insert({ reservation_id: r.id, kind: "rental", amount_cents: pricing.rental_total_cents, status: "pending", created_by: user.id }).select("id").single();
  if (error || !row) return { ok: false, error: "db_error" };
  const locale = r.locale === "en" ? "en" : "fr";
  const name = [vehicle?.make, vehicle?.model, vehicle?.trim].filter(Boolean).join(" ");
  const metadata = { reservation_id: r.id, payment_id: row.id, kind: "rental", reference: r.reference };
  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        locale,
        customer_email: c.email,
        client_reference_id: r.id,
        expires_at: Math.floor(expiresAt / 1000),
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "cad",
            unit_amount: pricing.rental_total_cents,
            product_data: {
              name: locale === "fr" ? `Location ${name} · ${r.reference}` : `${name} rental · ${r.reference}`,
              description: locale === "fr" ? `${pricing.billable_days} jour(s), taxes incluses. Le dépôt de garantie est une autorisation distincte.` : `${pricing.billable_days} day(s), taxes included. The security deposit is a separate authorization.`,
            },
          },
        }],
        payment_intent_data: { capture_method: "automatic", metadata, statement_descriptor_suffix: statementSuffix(), description: `Rental ${r.reference}` },
        metadata,
        success_url: `${env.siteUrl}/${locale}/account/reservations/${r.id}?paid=1`,
        cancel_url: `${env.siteUrl}/${locale}/account/reservations/${r.id}`,
      },
      { idempotencyKey: `rental-checkout:${row.id}` },
    );
    await db.from("payments").update({ stripe_checkout_session_id: session.id }).eq("id", row.id);
    await audit(user, "payment.checkout_started", "reservation", r.id, { payment_id: row.id, session: session.id, amount_cents: pricing.rental_total_cents });
    if (!session.url) return { ok: false, error: "stripe_error" };
    return { ok: true, url: session.url };
  } catch (e) {
    console.error("rental checkout failed", e);
    await db.from("payments").update({ status: "failed", failure_message: "checkout_create_failed" }).eq("id", row.id);
    return { ok: false, error: "stripe_error" };
  }
}

/**
 * Security deposit: a separate manual-capture authorization (a hold, not a
 * charge), opened only within the configured window before pickup so it stays
 * valid through the return inspection. Extended authorization is requested
 * when the card supports it; the real capture deadline is read back from Stripe.
 */
export async function startDepositAuthorization(reservationId: string): Promise<CheckoutResult> {
  const ctx = await ownReservation(reservationId);
  if ("error" in ctx) return { ok: false, error: ctx.error! };
  const { user, db, stripe, r, c, pricing } = ctx;
  if (r.status !== "confirmed") return { ok: false, error: "invalid_status" };
  if (pricing.deposit_cents <= 0) return { ok: false, error: "not_required" };
  const settings = await getAllSettings();
  const opensAt = new Date(r.pickup_at).getTime() - settings.booking.depositHoldWindowHours * HOUR;
  if (Date.now() < opensAt) return { ok: false, error: "too_early" };
  const { data: existing } = await db.from("deposit_authorizations").select("id, status, stripe_checkout_session_id").eq("reservation_id", r.id).in("status", ["pending_authorization", "authorized", "partially_captured", "fully_captured"]);
  if (existing?.some((d) => d.status !== "pending_authorization")) return { ok: false, error: "already_authorized" };
  for (const d of existing ?? []) {
    if (!d.stripe_checkout_session_id) continue;
    const s = await stripe.checkout.sessions.retrieve(d.stripe_checkout_session_id);
    if (s.status === "open" && s.url) return { ok: true, url: s.url };
    if (s.status === "expired") await db.from("deposit_authorizations").update({ status: "authorization_failed", failure_message: "checkout_expired" }).eq("id", d.id).eq("status", "pending_authorization");
  }

  const { data: row, error } = await db.from("deposit_authorizations").insert({ reservation_id: r.id, amount_requested_cents: pricing.deposit_cents, status: "pending_authorization", created_by: user.id }).select("id").single();
  if (error || !row) return { ok: false, error: "db_error" };
  const locale = r.locale === "en" ? "en" : "fr";
  const metadata = { reservation_id: r.id, deposit_id: row.id, kind: "deposit", reference: r.reference };
  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        locale,
        customer_email: c.email,
        client_reference_id: r.id,
        allowed_payment_method_types: ["card"], // holds are card-only
        expires_at: Math.floor((Date.now() + 2 * HOUR) / 1000),
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "cad",
            unit_amount: pricing.deposit_cents,
            product_data: {
              name: locale === "fr" ? `Dépôt de garantie (préautorisation) · ${r.reference}` : `Security deposit (authorization hold) · ${r.reference}`,
              description: locale === "fr" ? "Montant bloqué sur votre carte, non débité. Libéré après l'inspection de retour, sauf frais documentés selon votre contrat." : "Amount held on your card, not charged. Released after the return inspection unless documented charges apply under your agreement.",
            },
          },
        }],
        payment_intent_data: { capture_method: "manual", metadata, statement_descriptor_suffix: statementSuffix(), description: `Deposit hold ${r.reference}` },
        payment_method_options: { card: { request_extended_authorization: "if_available" } },
        metadata,
        success_url: `${env.siteUrl}/${locale}/account/reservations/${r.id}?deposit=1`,
        cancel_url: `${env.siteUrl}/${locale}/account/reservations/${r.id}`,
      },
      { idempotencyKey: `deposit-checkout:${row.id}` },
    );
    await db.from("deposit_authorizations").update({ stripe_checkout_session_id: session.id }).eq("id", row.id);
    await audit(user, "deposit.checkout_started", "reservation", r.id, { deposit_id: row.id, session: session.id, amount_cents: pricing.deposit_cents });
    if (!session.url) return { ok: false, error: "stripe_error" };
    return { ok: true, url: session.url };
  } catch (e) {
    console.error("deposit checkout failed", e);
    await db.from("deposit_authorizations").update({ status: "authorization_failed", failure_message: "checkout_create_failed" }).eq("id", row.id);
    return { ok: false, error: "stripe_error" };
  }
}
