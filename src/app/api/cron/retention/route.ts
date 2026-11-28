import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { audit } from "@/lib/audit";
import { verifyCron } from "@/lib/cron";

/**
 * Daily. Deletes renter document files and rows once the retention period
 * (Admin → Settings → Compliance) has passed since the renter's last rental,
 * unless an incident on any of their reservations is still open.
 * Also cleans up abandoned direct-upload objects.
 */
export async function GET(req: NextRequest) {
  if (!verifyCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createSupabaseAdmin();
  if (!db) return NextResponse.json({ skipped: "supabase_not_configured" });
  const settings = await getAllSettings();
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - settings.compliance.documentRetentionMonths);

  const { data: customers } = await db.from("customers").select("id, renter_documents!inner(id, storage_path, created_at), reservations(return_at, status, incidents(status))");
  let deleted = 0;
  for (const c of customers ?? []) {
    const res = (c.reservations ?? []) as { return_at: string; status: string; incidents: { status: string }[] }[];
    if (res.some((r) => ["requested", "pending_verification", "pending_approval", "pending_payment", "confirmed", "active", "disputed"].includes(r.status))) continue;
    if (res.some((r) => (r.incidents ?? []).some((i) => i.status !== "resolved" && i.status !== "charge_successful"))) continue;
    const lastActivity = Math.max(0, ...res.map((r) => new Date(r.return_at).getTime()), ...((c.renter_documents ?? []) as { created_at: string }[]).map((d) => new Date(d.created_at).getTime()));
    if (lastActivity > cutoff.getTime()) continue;
    const docs = (c.renter_documents ?? []) as { id: string; storage_path: string }[];
    const { error } = await db.storage.from("renter-documents").remove(docs.map((d) => d.storage_path));
    if (error) continue;
    await db.from("renter_documents").delete().in("id", docs.map((d) => d.id));
    await db.from("customers").update({ verification_status: "not_started", verified_at: null, verified_by: null }).eq("id", c.id);
    await audit(null, "privacy.documents_deleted_retention", "customer", c.id, { count: docs.length, retention_months: settings.compliance.documentRetentionMonths });
    deleted += docs.length;
  }

  // Objects uploaded with a signed URL but never confirmed keep the ".upload" suffix.
  let orphans = 0;
  for (const bucket of ["renter-documents", "inspection-photos", "incident-evidence", "vehicle-media"]) {
    orphans += await sweep(db, bucket, "");
  }
  return NextResponse.json({ deleted, orphans });
}

async function sweep(db: NonNullable<ReturnType<typeof createSupabaseAdmin>>, bucket: string, prefix: string, depth = 0): Promise<number> {
  if (depth > 3) return 0;
  const { data } = await db.storage.from(bucket).list(prefix, { limit: 1000 });
  let n = 0;
  const stale = Date.now() - 24 * 3600_000;
  for (const o of data ?? []) {
    const path = prefix ? `${prefix}/${o.name}` : o.name;
    if (!o.id) n += await sweep(db, bucket, path, depth + 1); // folder
    else if (o.name.endsWith(".upload") && new Date(o.created_at ?? 0).getTime() < stale) {
      await db.storage.from(bucket).remove([path]);
      n++;
    }
  }
  return n;
}
