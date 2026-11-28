"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser, isStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { allSubmitted, docChecklist, requiredDocTypes } from "@/lib/verification";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

const TYPES = ["drivers_licence_front", "drivers_licence_back", "proof_of_insurance", "faq27_endorsement", "additional_driver_licence", "other"] as const;
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };
const MAX = 15 * 1024 * 1024;

/** Checks the file's magic bytes so a renamed file can't pass as an image or PDF. */
async function sniff(file: File): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const hex = Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("89504e47")) return "image/png";
  if (hex.startsWith("25504446")) return "application/pdf";
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57454250") return "image/webp";
  if (hex.slice(8, 16) === "66747970") return "image/heic"; // ISO-BMFF (HEIC/HEIF)
  return null;
}

export type UploadResult = { ok: true } | { ok: false; error: string };

export async function uploadRenterDocument(_: UploadResult | null, form: FormData): Promise<UploadResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const rl = await rateLimit(`upload:${user.id}:${await clientIp()}`, 20, 3600);
  if (!rl.ok) return { ok: false, error: "rate_limited" };
  const type = z.enum(TYPES).safeParse(form.get("doc_type"));
  if (!type.success) return { ok: false, error: "invalid_type" };
  const reservationId = z.uuid().optional().catch(undefined).parse(form.get("reservation_id") || undefined);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "no_file" };
  if (file.size > MAX) return { ok: false, error: "too_large" };
  const realType = await sniff(file);
  if (!realType || !MIME[realType]) return { ok: false, error: "bad_type" };

  const db = createSupabaseAdmin();
  if (!db) return { ok: false, error: "not_configured" };
  const { data: customer } = await db.from("customers").select("id").eq("profile_id", user.id).single();
  if (!customer) return { ok: false, error: "no_customer" };
  if (reservationId) {
    const { data: own } = await db.from("reservations").select("id").eq("id", reservationId).eq("customer_id", customer.id).maybeSingle();
    if (!own) return { ok: false, error: "not_found" };
  }

  // Random object name: never derived from the user's file name.
  const path = `${customer.id}/${type.data}/${crypto.randomUUID()}.${MIME[realType]}`;
  const up = await db.storage.from("renter-documents").upload(path, file, { contentType: realType, upsert: false });
  if (up.error) return { ok: false, error: "upload_failed" };
  const { error } = await db.from("renter_documents").insert({
    customer_id: customer.id,
    reservation_id: reservationId ?? null,
    doc_type: type.data,
    storage_path: path,
    file_name: file.name.slice(0, 120),
    mime_type: realType,
    size_bytes: file.size,
    status: "submitted",
  });
  if (error) {
    await db.storage.from("renter-documents").remove([path]);
    return { ok: false, error: "db_error" };
  }
  await db.from("customers").update({ verification_status: "pending" }).eq("id", customer.id).in("verification_status", ["not_started", "more_info_requested", "rejected"]);
  await audit(user, "document.upload", "customer", customer.id, { type: type.data });
  await advanceVerifiedReservations(customer.id);
  revalidatePath(`/[locale]/account`, "layout");
  return { ok: true };
}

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

/** Short-lived (5 minute) signed URL. Staff, or the document's owner. Every view is audited. */
export async function getDocumentUrl(documentId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const db = createSupabaseAdmin();
  if (!db) return { ok: false, error: "not_configured" };
  const { data: doc } = await db.from("renter_documents").select("id, storage_path, customer_id, customers(profile_id)").eq("id", z.uuid().parse(documentId)).single();
  if (!doc) return { ok: false, error: "not_found" };
  const owner = (Array.isArray(doc.customers) ? doc.customers[0] : doc.customers) as { profile_id: string } | null;
  if (!isStaff(user) && owner?.profile_id !== user.id) return { ok: false, error: "forbidden" };
  const { data, error } = await db.storage.from("renter-documents").createSignedUrl(doc.storage_path, 300);
  if (error || !data) return { ok: false, error: "sign_failed" };
  await audit(user, "document.view", "document", doc.id, {});
  return { ok: true, url: data.signedUrl };
}
