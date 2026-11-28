"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { notifyCustomer } from "@/lib/email/notify";
import { getAllSettings } from "@/lib/data/admin-settings";
import { allApproved, docChecklist, requiredDocTypes } from "@/lib/verification";
import { advanceVerifiedReservations } from "@/lib/verification-server";

const id = z.uuid();
const reasonSchema = z.string().trim().min(3).max(1000);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function done(customerId: string) {
  revalidatePath(`/[locale]/admin/renters/${customerId}`, "page");
  revalidatePath(`/[locale]/admin`, "layout");
}

/** Recomputes the renter's overall verification status from their documents. */
async function syncCustomerStatus(db: Awaited<ReturnType<typeof staffContext>>["db"], customerId: string, reviewerId: string) {
  const settings = await getAllSettings();
  const { data: docs } = await db.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", customerId);
  const approved = allApproved(docChecklist(requiredDocTypes(settings), docs ?? []));
  const { data: c } = await db.from("customers").select("verification_status").eq("id", customerId).single();
  if (approved && c?.verification_status !== "approved") {
    await db.from("customers").update({ verification_status: "approved", verified_at: new Date().toISOString(), verified_by: reviewerId, verification_notes: null }).eq("id", customerId);
    return "approved" as const;
  }
  if (!approved && c?.verification_status === "approved") {
    await db.from("customers").update({ verification_status: "pending", verified_at: null, verified_by: null }).eq("id", customerId);
  }
  return null;
}

export async function reviewDocument(
  documentId: string,
  input: { decision: "approved" | "rejected" | "under_review"; expiresOn?: string; reason?: string; notes?: string },
): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const decision = z.enum(["approved", "rejected", "under_review"]).parse(input.decision);
    const { data: doc } = await db.from("renter_documents").select("id, customer_id, status, doc_type").eq("id", id.parse(documentId)).single();
    if (!doc) return { ok: false, error: "not_found" };
    let expiresOn: string | null = null;
    if (input.expiresOn) {
      const p = dateSchema.safeParse(input.expiresOn);
      if (!p.success) return { ok: false, error: "invalid_date" };
      expiresOn = p.data;
      if (decision === "approved" && new Date(`${expiresOn}T23:59:59Z`) < new Date()) return { ok: false, error: "already_expired" };
    }
    let reason: string | null = null;
    if (decision === "rejected") {
      const r = reasonSchema.safeParse(input.reason);
      if (!r.success) return { ok: false, error: "reason_required" };
      reason = r.data;
    }
    const notes = input.notes ? z.string().trim().max(2000).parse(input.notes) || null : null;
    const { error } = await db
      .from("renter_documents")
      .update({ status: decision, expires_on: expiresOn, rejection_reason: reason, review_notes: notes, reviewed_at: new Date().toISOString(), reviewed_by: user.id })
      .eq("id", doc.id);
    if (error) return { ok: false, error: "db_error" };
    await db.from("document_reviews").insert({ document_id: doc.id, reviewer_id: user.id, from_status: doc.status, to_status: decision, notes: reason ?? notes });
    await audit(user, `document.${decision}`, "document", doc.id, { customer_id: doc.customer_id, doc_type: doc.doc_type, expires_on: expiresOn });

    if (decision === "rejected") {
      await db.from("customers").update({ verification_status: "more_info_requested", verification_notes: reason }).eq("id", doc.customer_id);
      // The email carries the reason only, never document details.
      await notifyCustomer("document_rejected", doc.customer_id, { reason });
    } else if (decision === "approved") {
      const became = await syncCustomerStatus(db, doc.customer_id, user.id);
      if (became === "approved") {
        await audit(user, "customer.verified", "customer", doc.customer_id, {});
        await notifyCustomer("document_approved", doc.customer_id);
      }
      await advanceVerifiedReservations(doc.customer_id);
    }
    done(doc.customer_id);
    return { ok: true };
  });
}

export async function requestMoreDocuments(customerId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const r = reasonSchema.safeParse(reason);
    if (!r.success) return { ok: false, error: "reason_required" };
    const { error } = await db.from("customers").update({ verification_status: "more_info_requested", verification_notes: r.data }).eq("id", id.parse(customerId));
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "customer.more_info_requested", "customer", customerId, { reason: r.data });
    await notifyCustomer("document_required", customerId, { reason: r.data });
    done(customerId);
    return { ok: true };
  });
}

/** Overall decision on a renter. Rejection does not touch existing reservations; staff decide those separately. */
export async function setRenterVerification(customerId: string, status: "approved" | "rejected" | "pending", reason?: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const s = z.enum(["approved", "rejected", "pending"]).parse(status);
    const settings = await getAllSettings();
    if (s === "approved") {
      const { data: docs } = await db.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", id.parse(customerId));
      if (!allApproved(docChecklist(requiredDocTypes(settings), docs ?? []))) return { ok: false, error: "documents_not_approved" };
    }
    let notes: string | null = null;
    if (s === "rejected") {
      const r = reasonSchema.safeParse(reason);
      if (!r.success) return { ok: false, error: "reason_required" };
      notes = r.data;
    }
    await db
      .from("customers")
      .update({ verification_status: s, verification_notes: notes, verified_at: s === "approved" ? new Date().toISOString() : null, verified_by: s === "approved" ? user.id : null })
      .eq("id", customerId);
    await audit(user, `customer.verification_${s}`, "customer", customerId, { reason: notes });
    if (s === "approved") await notifyCustomer("document_approved", customerId);
    done(customerId);
    return { ok: true };
  });
}
