import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { notifyReservation, notifyCustomer } from "@/lib/email/notify";
import { verifyCron } from "@/lib/cron";

const HOUR = 3600_000;

/**
 * Hourly. Each message has an idempotency key, so re-runs never send twice:
 * - deposit request when the authorization window opens
 * - pickup reminder ~24 h before, return reminder ~6 h before
 * - document expiring before an upcoming rental
 */
export async function GET(req: NextRequest) {
  if (!verifyCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createSupabaseAdmin();
  if (!db) return NextResponse.json({ skipped: "supabase_not_configured" });
  const settings = await getAllSettings();
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const sent = { deposit: 0, pickup: 0, ret: 0, docs: 0 };

  const window = settings.booking.depositHoldWindowHours * HOUR;
  const { data: upcoming } = await db
    .from("reservations")
    .select("id, customer_id, pickup_at, return_at, deposit_authorizations(status), reservation_pricing(deposit_cents)")
    .eq("status", "confirmed")
    .gte("pickup_at", iso(now))
    .lte("pickup_at", iso(now + Math.max(window, 26 * HOUR)));
  for (const r of upcoming ?? []) {
    const pickup = new Date(r.pickup_at).getTime();
    const pricing = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { deposit_cents: number } | null;
    const held = ((r.deposit_authorizations ?? []) as { status: string }[]).some((d) => d.status === "authorized");
    if (!held && (pricing?.deposit_cents ?? 0) > 0 && pickup - now <= window) {
      await notifyReservation("deposit_request", r.id, { amountCents: pricing!.deposit_cents, idempotencyKey: `deposit_request:${r.id}` });
      sent.deposit++;
    }
    if (pickup - now <= 26 * HOUR && pickup - now >= 20 * HOUR) {
      await notifyReservation("pickup_reminder", r.id, { idempotencyKey: `pickup_reminder:${r.id}` });
      sent.pickup++;
    }
  }

  const { data: active } = await db.from("reservations").select("id, return_at").eq("status", "active").gte("return_at", iso(now)).lte("return_at", iso(now + 7 * HOUR));
  for (const r of active ?? []) {
    await notifyReservation("return_reminder", r.id, { idempotencyKey: `return_reminder:${r.id}` });
    sent.ret++;
  }

  // Approved documents that expire before an upcoming rental ends.
  const { data: soon } = await db.from("reservations").select("id, customer_id, return_at").in("status", ["pending_payment", "confirmed"]).lte("pickup_at", iso(now + 14 * 24 * HOUR));
  for (const r of soon ?? []) {
    const { data: docs } = await db.from("renter_documents").select("id").eq("customer_id", r.customer_id).eq("status", "approved").lt("expires_on", r.return_at.slice(0, 10)).limit(1);
    if (docs?.length) {
      await notifyCustomer("document_expiring", r.customer_id, { reservationId: r.id, idempotencyKey: `document_expiring:${r.id}` });
      sent.docs++;
    }
  }
  return NextResponse.json(sent);
}
