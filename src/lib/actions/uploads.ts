"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, isStaff, type SessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { issueTickets, pathInScope, verifyAndFinalize, type Ticket, type UploadKind } from "@/lib/uploads";
import { advanceVerifiedReservations } from "@/lib/verification-server";
import { DOC_TYPES } from "@/lib/doc-labels";

export type UploadScope = { docType?: string; reservationId?: string; inspectionId?: string; incidentId?: string; vehicleId?: string };
type Db = NonNullable<ReturnType<typeof createSupabaseAdmin>>;
type Resolved = { user: SessionUser; db: Db; prefix: string; ref: Record<string, string> };

const uuid = z.uuid();
const kindSchema = z.enum(["renter_document", "inspection_photo", "incident_evidence", "vehicle_image"]);

/** Authorizes the upload and derives the storage prefix from server-side data only. */
async function resolve(kind: UploadKind, scope: UploadScope): Promise<Resolved | { error: string }> {
  const user = await getSessionUser();
  if (!user) return { error: "unauthenticated" };
  const db = createSupabaseAdmin();
  if (!db) return { error: "not_configured" };
  if (kind === "renter_document") {
    const type = z.enum(DOC_TYPES as [string, ...string[]]).safeParse(scope.docType);
    if (!type.success) return { error: "invalid_type" };
    const { data: c } = await db.from("customers").select("id").eq("profile_id", user.id).single();
    if (!c) return { error: "no_customer" };
    let reservationId = "";
    if (scope.reservationId) {
      const { data: own } = await db.from("reservations").select("id").eq("id", uuid.parse(scope.reservationId)).eq("customer_id", c.id).maybeSingle();
      if (!own) return { error: "not_found" };
      reservationId = own.id;
    }
    return { user, db, prefix: `${c.id}/${type.data}`, ref: { customerId: c.id, docType: type.data, reservationId } };
  }
  if (!isStaff(user)) return { error: "forbidden" };
  if (kind === "inspection_photo") {
    const { data: ins } = await db.from("vehicle_inspections").select("id, reservation_id, kind, completed_at").eq("id", uuid.parse(scope.inspectionId)).single();
    if (!ins) return { error: "not_found" };
    if (ins.completed_at) return { error: "locked" };
    return { user, db, prefix: `${ins.reservation_id}/${ins.kind}`, ref: { inspectionId: ins.id, reservationId: ins.reservation_id, kind: ins.kind } };
  }
  if (kind === "incident_evidence") {
    const { data: inc } = await db.from("incidents").select("id").eq("id", uuid.parse(scope.incidentId)).single();
    if (!inc) return { error: "not_found" };
    return { user, db, prefix: inc.id, ref: { incidentId: inc.id } };
  }
  const { data: v } = await db.from("vehicles").select("id").eq("id", uuid.parse(scope.vehicleId)).single();
  if (!v) return { error: "not_found" };
  return { user, db, prefix: v.id, ref: { vehicleId: v.id } };
}

export async function requestUploads(kind: UploadKind, scope: UploadScope, files: { size: number; type: string }[]): Promise<{ ok: true; bucket: string; tickets: Ticket[] } | { ok: false; error: string }> {
  try {
    const k = kindSchema.parse(kind);
    const ctx = await resolve(k, scope);
    if ("error" in ctx) return { ok: false, error: ctx.error };
    const rl = await rateLimit(`upload:${ctx.user.id}:${await clientIp()}`, isStaff(ctx.user) ? 200 : 20, 3600);
    if (!rl.ok) return { ok: false, error: "rate_limited" };
    return await issueTickets(ctx.db, k, ctx.prefix, files.slice(0, 50));
  } catch {
    return { ok: false, error: "invalid" };
  }
}

export type CompleteExtra = { area?: string; caption?: string; evidenceKind?: string; description?: string; altFr?: string; altEn?: string; category?: string };

export async function completeUploads(kind: UploadKind, scope: UploadScope, files: { path: string; name: string }[], extra: CompleteExtra = {}): Promise<{ ok: true; accepted: number; rejected: number } | { ok: false; error: string }> {
  try {
    const k = kindSchema.parse(kind);
    const ctx = await resolve(k, scope);
    if ("error" in ctx) return { ok: false, error: ctx.error };
    const { db, user, prefix, ref } = ctx;
    let accepted = 0;
    let lastError = "";
    for (const f of files.slice(0, 50)) {
      if (!pathInScope(f.path, prefix)) { lastError = "invalid_path"; continue; }
      const v = await verifyAndFinalize(db, k, f.path);
      if (!v.ok) { lastError = v.error; continue; }
      const name = String(f.name ?? "").slice(0, 120) || null;
      let error: { message: string } | null = null;
      if (k === "renter_document") {
        ({ error } = await db.from("renter_documents").insert({ customer_id: ref.customerId, reservation_id: ref.reservationId || null, doc_type: ref.docType, storage_path: v.path, file_name: name, mime_type: v.mime, size_bytes: v.size, status: "submitted" }));
      } else if (k === "inspection_photo") {
        let itemId: string | null = null;
        if (extra.area) {
          const { data: item } = await db.from("inspection_items").select("id").eq("inspection_id", ref.inspectionId).eq("area", z.string().max(60).parse(extra.area)).maybeSingle();
          itemId = item?.id ?? null;
        }
        ({ error } = await db.from("inspection_photos").insert({ inspection_id: ref.inspectionId, item_id: itemId, storage_path: v.path, caption: extra.caption?.slice(0, 300) || null }));
      } else if (k === "incident_evidence") {
        const evKind = z.enum(["photo", "inspection", "receipt", "estimate", "document"]).catch("document").parse(extra.evidenceKind);
        ({ error } = await db.from("incident_evidence").insert({ incident_id: ref.incidentId, kind: evKind, storage_path: v.path, file_name: name, mime_type: v.mime, description: extra.description?.slice(0, 500) || null, uploaded_by: user.id }));
      } else {
        const { data: pub } = db.storage.from("vehicle-media").getPublicUrl(v.path);
        const { count } = await db.from("vehicle_images").select("id", { count: "exact", head: true }).eq("vehicle_id", ref.vehicleId);
        ({ error } = await db.from("vehicle_images").insert({
          vehicle_id: ref.vehicleId, storage_path: v.path, public_url: pub.publicUrl, alt_fr: extra.altFr?.slice(0, 200) || null, alt_en: extra.altEn?.slice(0, 200) || null,
          category: z.enum(["exterior", "interior", "dashboard", "seats", "wheels", "rear", "front", "side", "performance", "other"]).catch("exterior").parse(extra.category), sort_order: count ?? 0,
        }));
      }
      if (error) {
        await db.storage.from(({ renter_document: "renter-documents", inspection_photo: "inspection-photos", incident_evidence: "incident-evidence", vehicle_image: "vehicle-media" } as const)[k]).remove([v.path]);
        lastError = "db_error";
        continue;
      }
      accepted++;
    }

    const rejected = files.length - accepted;
    if (k === "renter_document" && accepted) {
      await db.from("customers").update({ verification_status: "pending" }).eq("id", ref.customerId).in("verification_status", ["not_started", "more_info_requested", "rejected"]);
      await audit(user, "document.upload", "customer", ref.customerId, { type: ref.docType });
      await advanceVerifiedReservations(ref.customerId);
      revalidatePath("/[locale]/account", "layout");
    } else if (k === "inspection_photo") {
      await audit(user, `inspection.${ref.kind}.photos`, "reservation", ref.reservationId, { inspection_id: ref.inspectionId, accepted, rejected });
      revalidatePath(`/[locale]/admin/inspections/${ref.reservationId}/${ref.kind}`, "page");
    } else if (k === "incident_evidence") {
      await audit(user, "incident.evidence_upload", "incident", ref.incidentId, { accepted, rejected });
      revalidatePath(`/[locale]/admin/incidents/${ref.incidentId}`, "page");
    } else if (accepted) {
      await audit(user, "vehicle.image_upload", "vehicle", ref.vehicleId, { accepted });
      revalidatePath("/", "layout");
    }
    if (accepted === 0) return { ok: false, error: lastError || "upload_failed" };
    return { ok: true, accepted, rejected };
  } catch (e) {
    console.error("completeUploads failed", e);
    return { ok: false, error: "invalid" };
  }
}
