"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { INSPECTION_AREAS, MIN_INSPECTION_PHOTOS } from "@/lib/inspection";
import { EXT, sniffFile } from "@/lib/file-sniff";

const id = z.uuid();
const kindSchema = z.enum(["pickup", "return"]);
const condition = z.enum(["not_checked", "ok", "minor_wear", "damage"]);

function done(reservationId: string, kind: string) {
  revalidatePath(`/[locale]/admin/inspections/${reservationId}/${kind}`, "page");
  revalidatePath(`/[locale]/admin/reservations/${reservationId}`, "page");
}

/** Creates the inspection with every checklist area (idempotent). */
export async function startInspection(reservationId: string, kind: "pickup" | "return"): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const k = kindSchema.parse(kind);
    const { data: r } = await db.from("reservations").select("id, status, vehicle_id").eq("id", id.parse(reservationId)).single();
    if (!r) return { ok: false, error: "not_found" };
    const allowed = k === "pickup" ? ["confirmed", "active"] : ["active", "completed", "disputed"];
    if (!allowed.includes(r.status)) return { ok: false, error: "invalid_status" };
    if (k === "return") {
      const { data: p } = await db.from("vehicle_inspections").select("completed_at").eq("reservation_id", r.id).eq("kind", "pickup").maybeSingle();
      if (!p?.completed_at) return { ok: false, error: "pickup_not_completed" };
    }
    const { data: existing } = await db.from("vehicle_inspections").select("id").eq("reservation_id", r.id).eq("kind", k).maybeSingle();
    if (existing) return { ok: true, data: { id: existing.id } };
    const { data: ins, error } = await db.from("vehicle_inspections").insert({ reservation_id: r.id, vehicle_id: r.vehicle_id, kind: k, inspector_id: user.id, inspector_name: user.fullName || user.email }).select("id").single();
    if (error || !ins) return { ok: false, error: error?.code === "23505" ? "exists" : "db_error" };
    await db.from("inspection_items").insert(INSPECTION_AREAS.map((a) => ({ inspection_id: ins.id, area: a.key })));
    await audit(user, `inspection.${k}.start`, "reservation", r.id, { inspection_id: ins.id });
    done(r.id, k);
    return { ok: true, data: { id: ins.id } };
  });
}

const saveSchema = z.object({
  odometer_km: z.number().int().min(0).max(2_000_000).nullable(),
  fuel_eighths: z.number().int().min(0).max(8).nullable(),
  notes: z.string().max(5000).nullable(),
  items: z.array(z.object({ area: z.string().max(60), condition, notes: z.string().max(1000).nullable() })).max(100),
});

export async function saveInspection(inspectionId: string, input: z.input<typeof saveSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const p = saveSchema.safeParse(input);
    if (!p.success) return { ok: false, error: "invalid" };
    const { data: ins } = await db.from("vehicle_inspections").select("id, reservation_id, kind, completed_at").eq("id", id.parse(inspectionId)).single();
    if (!ins) return { ok: false, error: "not_found" };
    if (ins.completed_at) return { ok: false, error: "locked" };
    await db.from("vehicle_inspections").update({ odometer_km: p.data.odometer_km, fuel_eighths: p.data.fuel_eighths, notes: p.data.notes }).eq("id", ins.id);
    const valid = new Set(INSPECTION_AREAS.map((a) => a.key));
    for (const it of p.data.items.filter((i) => valid.has(i.area))) {
      await db.from("inspection_items").update({ condition: it.condition, notes: it.notes || null }).eq("inspection_id", ins.id).eq("area", it.area);
    }
    await audit(user, `inspection.${ins.kind}.save`, "reservation", ins.reservation_id, { inspection_id: ins.id });
    done(ins.reservation_id, ins.kind);
    return { ok: true };
  });
}

export async function uploadInspectionPhoto(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const inspectionId = id.parse(form.get("inspection_id"));
    const area = z.string().max(60).optional().catch(undefined).parse(form.get("area") || undefined);
    const caption = z.string().max(300).optional().catch(undefined).parse(form.get("caption") || undefined);
    const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { ok: false, error: "no_file" };
    if (files.length > 20) return { ok: false, error: "too_many" };
    const { data: ins } = await db.from("vehicle_inspections").select("id, reservation_id, kind, completed_at").eq("id", inspectionId).single();
    if (!ins) return { ok: false, error: "not_found" };
    if (ins.completed_at) return { ok: false, error: "locked" };
    let itemId: string | null = null;
    if (area) {
      const { data: item } = await db.from("inspection_items").select("id").eq("inspection_id", ins.id).eq("area", area).maybeSingle();
      itemId = item?.id ?? null;
    }
    let uploaded = 0;
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) continue;
      const type = await sniffFile(file);
      if (!type || type === "application/pdf") continue;
      const path = `${ins.reservation_id}/${ins.kind}/${crypto.randomUUID()}.${EXT[type]}`;
      const up = await db.storage.from("inspection-photos").upload(path, file, { contentType: type, upsert: false });
      if (up.error) continue;
      await db.from("inspection_photos").insert({ inspection_id: ins.id, item_id: itemId, storage_path: path, caption: caption ?? null });
      uploaded++;
    }
    await audit(user, `inspection.${ins.kind}.photos`, "reservation", ins.reservation_id, { inspection_id: ins.id, uploaded, rejected: files.length - uploaded });
    done(ins.reservation_id, ins.kind);
    return uploaded === files.length ? { ok: true } : { ok: false, error: uploaded ? "some_rejected" : "bad_type" };
  });
}

/**
 * Locks the inspection. Requires odometer, fuel, every area checked and the
 * minimum photo set. The renter's acknowledgement is their typed name (in
 * person); if they are absent, staff must say so explicitly.
 */
export async function completeInspection(inspectionId: string, input: { renterName?: string; renterAbsentReason?: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: ins } = await db.from("vehicle_inspections").select("*, inspection_items(condition), inspection_photos(id)").eq("id", id.parse(inspectionId)).single();
    if (!ins) return { ok: false, error: "not_found" };
    if (ins.completed_at) return { ok: false, error: "locked" };
    if (ins.odometer_km == null || ins.fuel_eighths == null) return { ok: false, error: "odometer_fuel_required" };
    if ((ins.inspection_items as { condition: string }[]).some((i) => i.condition === "not_checked")) return { ok: false, error: "items_unchecked" };
    if ((ins.inspection_photos as unknown[]).length < MIN_INSPECTION_PHOTOS) return { ok: false, error: "photos_required" };
    const name = z.string().trim().min(3).max(120).safeParse(input.renterName);
    const absent = z.string().trim().min(10).max(500).safeParse(input.renterAbsentReason);
    if (!name.success && !absent.success) return { ok: false, error: "ack_required" };
    const now = new Date().toISOString();
    await db.from("vehicle_inspections").update({
      completed_at: now,
      inspector_id: user.id,
      inspector_name: user.fullName || user.email,
      renter_ack_name: name.success ? name.data : null,
      renter_acknowledged_at: name.success ? now : null,
      notes: absent.success && !name.success ? `${ins.notes ? `${ins.notes}\n\n` : ""}[Renter absent] ${absent.data}` : ins.notes,
    }).eq("id", ins.id);
    if (ins.kind === "return") await db.from("reservations").update({ actual_return_at: now }).eq("id", ins.reservation_id).is("actual_return_at", null);
    if (ins.kind === "pickup") await db.from("reservations").update({ actual_pickup_at: now }).eq("id", ins.reservation_id).is("actual_pickup_at", null);
    await audit(user, `inspection.${ins.kind}.complete`, "reservation", ins.reservation_id, { inspection_id: ins.id, renter_acknowledged: name.success, odometer_km: ins.odometer_km, fuel_eighths: ins.fuel_eighths });
    done(ins.reservation_id, ins.kind);
    return { ok: true };
  });
}
