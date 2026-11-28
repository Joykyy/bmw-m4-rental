import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { notifyReservation } from "@/lib/email/notify";
import { verifyCron } from "@/lib/cron";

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
  for (const r of data ?? []) {
    const { error } = await db.from("reservations").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancellation_reason: r.status === "pending_payment" ? "Payment not received in time" : "Verification not completed in time" }).eq("id", r.id).eq("status", r.status);
    if (!error) {
      expired++;
      await audit(null, "reservation.hold_expired", "reservation", r.id, { from: r.status });
      await notifyReservation("cancellation_confirmed", r.id, { idempotencyKey: `cancelled:${r.id}` });
    }
  }
  return NextResponse.json({ expired });
}
