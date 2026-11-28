import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser, isStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { toCsv } from "@/lib/reports";

export const dynamic = "force-dynamic";

/** Staff-only CSV exports. No document data, card data or free-text renter content. */
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const db = createSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const type = req.nextUrl.searchParams.get("type");
  const fromParam = req.nextUrl.searchParams.get("from") ?? "";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? `${fromParam}T00:00:00Z` : new Date(Date.now() - 365 * 86400_000).toISOString();
  let csv: string;
  if (type === "payments") {
    const { data } = await db.from("payments").select("id, kind, status, amount_cents, amount_refunded_cents, currency, paid_at, stripe_payment_intent_id, reservations(reference)").gte("created_at", from).order("created_at");
    csv = toCsv((data ?? []).map((p) => ({ ...p, reference: (Array.isArray(p.reservations) ? p.reservations[0] : p.reservations as { reference: string } | null)?.reference, amount: (p.amount_cents / 100).toFixed(2), refunded: (p.amount_refunded_cents / 100).toFixed(2) })), ["reference", "kind", "status", "amount", "refunded", "currency", "paid_at", "stripe_payment_intent_id", "id"]);
  } else if (type === "reservations") {
    const { data } = await db.from("reservations").select("reference, status, pickup_at, return_at, created_at, reservation_pricing(billable_days, rental_total_cents, tax_total_cents, deposit_cents)").gte("created_at", from).order("pickup_at");
    csv = toCsv((data ?? []).map((r) => {
      const p = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { billable_days: number; rental_total_cents: number; tax_total_cents: number; deposit_cents: number } | null;
      return { ...r, days: p?.billable_days, total: p ? (p.rental_total_cents / 100).toFixed(2) : "", taxes: p ? (p.tax_total_cents / 100).toFixed(2) : "", deposit: p ? (p.deposit_cents / 100).toFixed(2) : "" };
    }), ["reference", "status", "pickup_at", "return_at", "days", "total", "taxes", "deposit", "created_at"]);
  } else return NextResponse.json({ error: "invalid_type" }, { status: 400 });
  await audit(user, "report.export", "report", null, { type, from });
  return new NextResponse(`﻿${csv}`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
