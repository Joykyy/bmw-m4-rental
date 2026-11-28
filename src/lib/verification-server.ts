import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { allSubmitted, docChecklist, requiredDocTypes } from "@/lib/verification";

/** Once every required document is in, waiting requests move to staff review. */
export async function advanceVerifiedReservations(customerId: string) {
  const db = createSupabaseAdmin();
  if (!db) return;
  const settings = await getAllSettings();
  const [{ data: docs }, { data: waiting }] = await Promise.all([
    db.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", customerId),
    db.from("reservations").select("id, return_at").eq("customer_id", customerId).eq("status", "pending_verification"),
  ]);
  for (const r of waiting ?? []) {
    if (allSubmitted(docChecklist(requiredDocTypes(settings), docs ?? [], new Date(r.return_at)))) {
      await db.from("reservations").update({ status: "pending_approval" }).eq("id", r.id).eq("status", "pending_verification");
    }
  }
}

