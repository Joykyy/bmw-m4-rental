"use server";

import { z } from "zod";
import { getSessionUser, isStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { audit } from "@/lib/audit";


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
