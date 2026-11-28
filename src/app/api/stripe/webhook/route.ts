import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { syncDeposit, syncRefunds, syncRentalPayment } from "@/lib/stripe-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe webhook. Verifies the signature against the raw body, records each
 * event id once (stripe_events), then reconciles the affected rows from
 * Stripe's own records. Returns 500 on processing errors so Stripe retries.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const db = createSupabaseAdmin();
  if (!stripe || !secret || !db) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "missing_signature" }, { status: 400 });
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  // Idempotency: skip events already processed successfully.
  const { data: seen } = await db.from("stripe_events").select("processed_at").eq("id", event.id).maybeSingle();
  if (seen?.processed_at) return NextResponse.json({ received: true, duplicate: true });
  if (!seen) await db.from("stripe_events").insert({ id: event.id, type: event.type, livemode: event.livemode });

  try {
    await handle(db, event);
    await db.from("stripe_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error("stripe webhook processing failed", event.type, event.id, e);
    await db.from("stripe_events").update({ error: String(e instanceof Error ? e.message : e).slice(0, 500) }).eq("id", event.id);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}

type Db = NonNullable<ReturnType<typeof createSupabaseAdmin>>;

async function byPaymentIntent(db: Db, piId: string | null | undefined, meta?: Stripe.Metadata | null) {
  if (meta?.payment_id) return { kind: "payment" as const, id: meta.payment_id };
  if (meta?.deposit_id) return { kind: "deposit" as const, id: meta.deposit_id };
  if (!piId) return null;
  const [{ data: p }, { data: d }] = await Promise.all([
    db.from("payments").select("id").eq("stripe_payment_intent_id", piId).maybeSingle(),
    db.from("deposit_authorizations").select("id").eq("stripe_payment_intent_id", piId).maybeSingle(),
  ]);
  if (p) return { kind: "payment" as const, id: p.id };
  if (d) return { kind: "deposit" as const, id: d.id };
  return null;
}

async function sync(db: Db, target: { kind: "payment" | "deposit"; id: string } | null) {
  if (!target || !/^[0-9a-f-]{36}$/.test(target.id)) return;
  if (target.kind === "payment") await syncRentalPayment(db, target.id);
  else await syncDeposit(db, target.id);
}

async function handle(db: Db, event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const s = event.data.object;
      const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
      await sync(db, await byPaymentIntent(db, pi, s.metadata));
      return;
    }
    case "payment_intent.succeeded":
    case "payment_intent.amount_capturable_updated":
    case "payment_intent.payment_failed":
    case "payment_intent.canceled": {
      const pi = event.data.object;
      await sync(db, await byPaymentIntent(db, pi.id, pi.metadata));
      return;
    }
    case "charge.refunded":
    case "charge.captured": {
      const ch = event.data.object;
      const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
      const target = await byPaymentIntent(db, pi, ch.metadata);
      if (target?.kind === "payment") await syncRefunds(db, target.id);
      else await sync(db, target);
      return;
    }
    case "refund.created":
    case "refund.updated":
    case "refund.failed": {
      const rf = event.data.object;
      const pi = typeof rf.payment_intent === "string" ? rf.payment_intent : rf.payment_intent?.id;
      const target = await byPaymentIntent(db, pi, null);
      if (target?.kind === "payment") await syncRefunds(db, target.id);
      return;
    }
    case "charge.dispute.created": {
      const dispute = event.data.object;
      const pi = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
      const target = await byPaymentIntent(db, pi, null);
      if (!target) return;
      const table = target.kind === "payment" ? "payments" : "deposit_authorizations";
      const { data: row } = await db.from(table).select("reservation_id").eq("id", target.id).single();
      if (row) {
        await db.from("audit_logs").insert({ action: "stripe.dispute_created", entity_type: "reservation", entity_id: row.reservation_id, details: { dispute: dispute.id, amount: dispute.amount, reason: dispute.reason } });
        await db.from("reservations").update({ status: "disputed" }).eq("id", row.reservation_id).in("status", ["completed", "active", "confirmed"]);
      }
      return;
    }
    default:
      return; // Not used; acknowledged so Stripe stops retrying.
  }
}
