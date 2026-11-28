"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getStripe, statementSuffix } from "@/lib/stripe";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";

async function ownIncident(incidentId: string) {
  const user = await getSessionUser();
  if (!user) return null;
  const db = createSupabaseAdmin();
  if (!db) return null;
  const { data: inc } = await db.from("incidents").select("*, customers!inner(profile_id, email), reservations!inner(reference, locale)").eq("id", z.uuid().parse(incidentId)).single();
  const c = inc ? ((Array.isArray(inc.customers) ? inc.customers[0] : inc.customers) as { profile_id: string; email: string }) : null;
  // Renters only ever see incidents they were notified about.
  if (!inc || !c || c.profile_id !== user.id || !inc.renter_notified_at) return null;
  const r = (Array.isArray(inc.reservations) ? inc.reservations[0] : inc.reservations) as { reference: string; locale: string };
  return { user, db, inc, email: c.email, r };
}

export type RespondState = { ok: true } | { ok: false; error: string } | null;

export async function respondToIncident(_: RespondState, form: FormData): Promise<RespondState> {
  const ctx = await ownIncident(String(form.get("incident_id")));
  if (!ctx) return { ok: false, error: "not_found" };
  const rl = await rateLimit(`incident:${ctx.user.id}:${await clientIp()}`, 10, 3600);
  if (!rl.ok) return { ok: false, error: "rate_limited" };
  const text = z.string().trim().min(5).max(5000).safeParse(form.get("response"));
  if (!text.success) return { ok: false, error: "invalid" };
  const accepted = form.get("accept") === "on";
  const body = `${accepted ? "[Accepts the proposed charge] " : ""}${text.data}`;
  const previous = ctx.inc.renter_response ? `${ctx.inc.renter_response}\n\n---\n` : "";
  await ctx.db.from("incidents").update({
    renter_response: `${previous}${new Date().toISOString()}: ${body}`.slice(-20000),
    renter_responded_at: new Date().toISOString(),
    status: !accepted && ["awaiting_renter_response", "approved_for_charge"].includes(ctx.inc.status) ? "disputed" : ctx.inc.status === "awaiting_renter_response" ? "under_review" : ctx.inc.status,
  }).eq("id", ctx.inc.id);
  await audit(ctx.user, "incident.renter_response", "incident", ctx.inc.id, { accepted });
  revalidatePath(`/[locale]/account/incidents/${ctx.inc.id}`, "page");
  return { ok: true };
}

/** The renter pays an approved incident charge through Checkout (used when no deposit capture is made). */
export async function startIncidentCheckout(incidentId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ctx = await ownIncident(incidentId);
  if (!ctx) return { ok: false, error: "not_found" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "payments_not_configured" };
  const { inc, db, user, r } = ctx;
  if (inc.status !== "approved_for_charge" && inc.status !== "charge_failed") return { ok: false, error: "invalid_status" };
  const due = (inc.proposed_charge_cents ?? 0) - inc.charged_cents;
  if (due <= 0) return { ok: false, error: "nothing_due" };
  const { data: open } = await db.from("payments").select("id, stripe_checkout_session_id, amount_cents").eq("incident_id", inc.id).eq("status", "pending");
  for (const p of open ?? []) {
    if (!p.stripe_checkout_session_id) continue;
    const s = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
    if (s.status === "open" && s.url && p.amount_cents === due) return { ok: true, url: s.url };
  }
  const { data: row, error } = await db.from("payments").insert({ reservation_id: inc.reservation_id, incident_id: inc.id, kind: "incident_charge", amount_cents: due, status: "pending", created_by: user.id }).select("id").single();
  if (error || !row) return { ok: false, error: "db_error" };
  const locale = r.locale === "en" ? "en" : "fr";
  const metadata = { reservation_id: inc.reservation_id, payment_id: row.id, incident_id: inc.id, kind: "incident_charge", reference: inc.reference };
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment", locale, customer_email: ctx.email, client_reference_id: inc.reservation_id,
      expires_at: Math.floor((Date.now() + 23 * 3600_000) / 1000),
      line_items: [{ quantity: 1, price_data: { currency: "cad", unit_amount: due, product_data: { name: locale === "fr" ? `Frais d'incident ${inc.reference} · ${r.reference}` : `Incident charge ${inc.reference} · ${r.reference}` } } }],
      payment_intent_data: { metadata, statement_descriptor_suffix: statementSuffix(), description: `Incident ${inc.reference}` },
      metadata,
      success_url: `${env.siteUrl}/${locale}/account/incidents/${inc.id}?paid=1`,
      cancel_url: `${env.siteUrl}/${locale}/account/incidents/${inc.id}`,
    }, { idempotencyKey: `incident-checkout:${row.id}` });
    await db.from("payments").update({ stripe_checkout_session_id: session.id }).eq("id", row.id);
    await audit(user, "incident.checkout_started", "incident", inc.id, { payment_id: row.id, amount_cents: due });
    return session.url ? { ok: true, url: session.url } : { ok: false, error: "stripe_error" };
  } catch (e) {
    console.error("incident checkout failed", e);
    await db.from("payments").update({ status: "failed", failure_message: "checkout_create_failed" }).eq("id", row.id);
    return { ok: false, error: "stripe_error" };
  }
}
