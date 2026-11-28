"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { notifyReservation } from "@/lib/email/notify";
import { parseMoneyToCents } from "@/lib/money";
import { EXT, sniffFile } from "@/lib/file-sniff";

const id = z.uuid();
const TYPES = ["damage", "excess_mileage", "late_return", "cleaning", "lost_key", "fuel", "other"] as const;
/** Minimum time the renter gets to respond before a charge can be approved without their reply. */
const RESPONSE_WINDOW_HOURS = 72;

function done(incidentId: string, reservationId?: string) {
  revalidatePath(`/[locale]/admin/incidents/${incidentId}`, "page");
  if (reservationId) revalidatePath(`/[locale]/admin/reservations/${reservationId}`, "page");
  revalidatePath(`/[locale]/admin`, "layout");
}

export async function createIncident(_: ActionResult<{ id: string }> | null, form: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const g = (k: string) => (form.get(k) as string | null)?.trim() || undefined;
    const parsed = z.object({
      reservation_id: z.uuid(),
      inspection_id: z.uuid().optional(),
      type: z.enum(TYPES),
      occurred_at: z.string().optional(),
      description: z.string().min(10).max(5000),
      contract_clause: z.string().max(1000).optional(),
      charge_calculation: z.string().max(3000).optional(),
    }).safeParse({ reservation_id: g("reservation_id"), inspection_id: g("inspection_id"), type: g("type"), occurred_at: g("occurred_at"), description: g("description"), contract_clause: g("contract_clause"), charge_calculation: g("charge_calculation") });
    if (!parsed.success) return { ok: false, error: "invalid" };
    const proposed = g("proposed_charge") ? parseMoneyToCents(g("proposed_charge")) : null;
    if (g("proposed_charge") && proposed == null) return { ok: false, error: "invalid_amount" };
    const { data: r } = await db.from("reservations").select("id, vehicle_id, customer_id").eq("id", parsed.data.reservation_id).single();
    if (!r) return { ok: false, error: "not_found" };
    const occurred = parsed.data.occurred_at ? new Date(parsed.data.occurred_at) : null;
    const { data: inc, error } = await db.from("incidents").insert({
      reservation_id: r.id, vehicle_id: r.vehicle_id, customer_id: r.customer_id, inspection_id: parsed.data.inspection_id ?? null,
      type: parsed.data.type, occurred_at: occurred && !isNaN(occurred.getTime()) ? occurred.toISOString() : null,
      description: parsed.data.description, contract_clause: parsed.data.contract_clause ?? null,
      proposed_charge_cents: proposed, charge_calculation: parsed.data.charge_calculation ?? null, created_by: user.id,
    }).select("id").single();
    if (error || !inc) return { ok: false, error: "db_error" };
    await audit(user, "incident.create", "incident", inc.id, { reservation_id: r.id, type: parsed.data.type, proposed_charge_cents: proposed });
    await audit(user, "incident.create", "reservation", r.id, { incident_id: inc.id });
    done(inc.id, r.id);
    return { ok: true, data: { id: inc.id } };
  });
}

/** Edits are allowed until a charge is approved; the basis confirmation is reset when the facts change. */
export async function updateIncident(incidentId: string, input: { description: string; contractClause: string; proposedCharge: string; chargeCalculation: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: inc } = await db.from("incidents").select("*").eq("id", id.parse(incidentId)).single();
    if (!inc) return { ok: false, error: "not_found" };
    if (!["reported", "under_review", "awaiting_renter_response", "disputed"].includes(inc.status)) return { ok: false, error: "locked" };
    const description = z.string().trim().min(10).max(5000).safeParse(input.description);
    if (!description.success) return { ok: false, error: "invalid" };
    const proposed = input.proposedCharge.trim() ? parseMoneyToCents(input.proposedCharge) : null;
    if (input.proposedCharge.trim() && proposed == null) return { ok: false, error: "invalid_amount" };
    const patch = { description: description.data, contract_clause: input.contractClause.trim().slice(0, 1000) || null, proposed_charge_cents: proposed, charge_calculation: input.chargeCalculation.trim().slice(0, 3000) || null };
    const changed = patch.description !== inc.description || patch.contract_clause !== inc.contract_clause || patch.proposed_charge_cents !== inc.proposed_charge_cents || patch.charge_calculation !== inc.charge_calculation;
    await db.from("incidents").update({ ...patch, ...(changed ? { basis_confirmed_at: null, basis_confirmed_by: null } : {}) }).eq("id", inc.id);
    await audit(user, "incident.update", "incident", inc.id, { before: { proposed_charge_cents: inc.proposed_charge_cents, contract_clause: inc.contract_clause }, after: { proposed_charge_cents: proposed, contract_clause: patch.contract_clause }, basis_reset: changed && Boolean(inc.basis_confirmed_at) });
    if (changed && inc.renter_notified_at) {
      // The renter must see the corrected facts before anything is charged.
      await db.from("incidents").update({ renter_notified_at: null, status: "under_review" }).eq("id", inc.id);
    }
    done(inc.id, inc.reservation_id);
    return { ok: true };
  });
}

export async function uploadIncidentEvidence(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const incidentId = id.parse(form.get("incident_id"));
    const kind = z.enum(["photo", "inspection", "receipt", "estimate", "document"]).catch("document").parse(form.get("kind"));
    const description = z.string().max(500).optional().catch(undefined).parse(form.get("description") || undefined);
    const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { ok: false, error: "no_file" };
    const { data: inc } = await db.from("incidents").select("id, reservation_id").eq("id", incidentId).single();
    if (!inc) return { ok: false, error: "not_found" };
    let uploaded = 0;
    for (const file of files.slice(0, 20)) {
      if (file.size > 25 * 1024 * 1024) continue;
      const type = await sniffFile(file);
      if (!type) continue;
      const path = `${inc.id}/${crypto.randomUUID()}.${EXT[type]}`;
      const up = await db.storage.from("incident-evidence").upload(path, file, { contentType: type, upsert: false });
      if (up.error) continue;
      await db.from("incident_evidence").insert({ incident_id: inc.id, kind, storage_path: path, file_name: file.name.slice(0, 120), mime_type: type, description: description ?? null, uploaded_by: user.id });
      uploaded++;
    }
    await audit(user, "incident.evidence_upload", "incident", inc.id, { uploaded, kind });
    done(inc.id);
    return uploaded === files.length ? { ok: true } : { ok: false, error: uploaded ? "some_rejected" : "bad_type" };
  });
}

/** Emails the renter and shows the incident in their dashboard. Starts the response window. */
export async function notifyRenterOfIncident(incidentId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: inc } = await db.from("incidents").select("*, incident_evidence(id)").eq("id", id.parse(incidentId)).single();
    if (!inc) return { ok: false, error: "not_found" };
    if (!["reported", "under_review", "disputed"].includes(inc.status)) return { ok: false, error: "invalid_status" };
    if ((inc.incident_evidence as unknown[]).length === 0) return { ok: false, error: "evidence_required" };
    const now = new Date();
    await db.from("incidents").update({ status: "awaiting_renter_response", renter_notified_at: now.toISOString(), renter_notification_method: "email_and_dashboard", response_due_at: new Date(now.getTime() + RESPONSE_WINDOW_HOURS * 3600_000).toISOString() }).eq("id", inc.id);
    // The email says an incident exists and links to the dashboard; it carries no evidence or documents.
    await notifyReservation("incident_notice", inc.reservation_id, { amountCents: inc.proposed_charge_cents ?? undefined, idempotencyKey: `incident_notice:${inc.id}:${now.getTime()}` });
    await audit(user, "incident.renter_notified", "incident", inc.id, { response_due_hours: RESPONSE_WINDOW_HOURS });
    done(inc.id, inc.reservation_id);
    return { ok: true };
  });
}

/** Staff confirm the charge has a documented basis: a clause, a calculation and evidence. */
export async function confirmIncidentBasis(incidentId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: inc } = await db.from("incidents").select("*, incident_evidence(id)").eq("id", id.parse(incidentId)).single();
    if (!inc) return { ok: false, error: "not_found" };
    if (!inc.contract_clause || !inc.charge_calculation || inc.proposed_charge_cents == null) return { ok: false, error: "basis_incomplete" };
    if ((inc.incident_evidence as unknown[]).length === 0) return { ok: false, error: "evidence_required" };
    await db.from("incidents").update({ basis_confirmed_at: new Date().toISOString(), basis_confirmed_by: user.id }).eq("id", inc.id);
    await audit(user, "incident.basis_confirmed", "incident", inc.id, { proposed_charge_cents: inc.proposed_charge_cents, clause: inc.contract_clause });
    done(inc.id, inc.reservation_id);
    return { ok: true };
  });
}

/**
 * Approves a charge. Requires the basis to be confirmed and the renter to have
 * been notified, and either their response or the end of the response window
 * (or a written override). This does not charge anything by itself.
 */
export async function approveIncidentCharge(incidentId: string, note: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const why = z.string().trim().min(10).max(2000).safeParse(note);
    if (!why.success) return { ok: false, error: "reason_required" };
    const { data: inc } = await db.from("incidents").select("*").eq("id", id.parse(incidentId)).single();
    if (!inc) return { ok: false, error: "not_found" };
    if (!["awaiting_renter_response", "under_review", "disputed", "charge_failed"].includes(inc.status)) return { ok: false, error: "invalid_status" };
    if (!inc.basis_confirmed_at) return { ok: false, error: "basis_not_confirmed" };
    if (!inc.renter_notified_at) return { ok: false, error: "renter_not_notified" };
    const windowOver = inc.response_due_at && new Date(inc.response_due_at) < new Date();
    if (!inc.renter_responded_at && !windowOver) return { ok: false, error: "awaiting_response" };
    await db.from("incidents").update({ status: "approved_for_charge" }).eq("id", inc.id);
    await audit(user, "incident.approved_for_charge", "incident", inc.id, { note: why.data, renter_responded: Boolean(inc.renter_responded_at), proposed_charge_cents: inc.proposed_charge_cents });
    done(inc.id, inc.reservation_id);
    return { ok: true };
  });
}

export async function setIncidentStatus(incidentId: string, status: "under_review" | "disputed" | "resolved", note: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const s = z.enum(["under_review", "disputed", "resolved"]).parse(status);
    const why = z.string().trim().min(5).max(2000).safeParse(note);
    if (!why.success) return { ok: false, error: "reason_required" };
    const { data: inc } = await db.from("incidents").select("id, status, reservation_id").eq("id", id.parse(incidentId)).single();
    if (!inc) return { ok: false, error: "not_found" };
    if (inc.status === "charge_submitted") return { ok: false, error: "charge_in_progress" };
    await db.from("incidents").update({ status: s }).eq("id", inc.id);
    await db.from("internal_notes").insert({ entity_type: "incident", entity_id: inc.id, body: `[${s}] ${why.data}`, author_id: user.id });
    await audit(user, `incident.${s}`, "incident", inc.id, { from: inc.status, note: why.data });
    done(inc.id, inc.reservation_id);
    return { ok: true };
  });
}
