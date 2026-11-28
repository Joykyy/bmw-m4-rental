import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { notifyReservation } from "@/lib/email/notify";
import { verifyCron } from "@/lib/cron";
import { getStripe } from "@/lib/stripe";
import { syncRentalPayment } from "@/lib/stripe-sync";

/** Releases calendar holds on requests that were never verified or paid in time. */
export async function GET(req: NextRequest) {
  if (!verifyCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createSupabaseAdmin();
  if (!db) return NextResponse.json({ skipped: "supabase_not_configured" });
  const { data } = await db
    .from("reservations")
    .select("id, status")
    .in("status", ["requested", "pending_verification", "pending_payment"])
    .lt("hold_expires_at", new Date().toISOString());
  let expired = 0;
  const stripe = getStripe();
  for (const r of data ?? []) {
    if (r.status === "pending_payment" && stripe) {
      // Close any open Checkout first, then re-check with Stripe so a payment that just went through is never cancelled.
      const { data: pending } = await db.from("payments").select("id, stripe_checkout_session_id").eq("reservation_id", r.id).eq("status", "pending");
      for (const p of pending ?? []) {
        if (p.stripe_checkout_session_id) {
          try {
            const s = await stripe.checkout.sessions.retrieve(p.stripe_checkout_session_id);
            if (s.status === "open") await stripe.checkout.sessions.expire(s.id);
          } catch (e) {
            console.error("expire session failed", p.id, e);
            continue;
          }
        }
        await syncRentalPayment(db, p.id);
      }
      const { data: now } = await db.from("reservations").select("status").eq("id", r.id).single();
      if (now?.status !== "pending_payment") continue;
    }
    const { error } = await db.from("reservations").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancellation_reason: r.status === "pending_payment" ? "Payment not received in time" : "Verification not completed in time" }).eq("id", r.id).eq("status", r.status);
    if (!error) {
      expired++;
      await audit(null, "reservation.hold_expired", "reservation", r.id, { from: r.status });
      await notifyReservation("cancellation_confirmed", r.id, { idempotencyKey: `cancelled:${r.id}` });
    }
  }
  return NextResponse.json({ expired });
}
