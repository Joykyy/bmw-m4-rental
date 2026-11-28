"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { parseMoneyToCents } from "@/lib/money";

const bilingual = z.object({ fr: z.string().max(300).default(""), en: z.string().max(300).default("") });
const vehicleSchema = z.object({
  id: z.uuid().optional(),
  slug: z.string().regex(/^[a-z0-9-]{3,80}$/),
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(60),
  trim: z.string().trim().max(60).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional().or(z.literal("").transform(() => undefined)),
  seats: z.coerce.number().int().min(1).max(9).optional().or(z.literal("").transform(() => undefined)),
  mileage_km_per_day: z.coerce.number().int().min(0).max(5000).optional().or(z.literal("").transform(() => undefined)),
  min_days: z.coerce.number().int().min(1).max(90),
  status: z.enum(["available", "reserved", "rented", "maintenance", "unavailable"]),
  is_published: z.boolean(),
  transmission_fr: z.string().max(60).optional(), transmission_en: z.string().max(60).optional(),
  fuel_type_fr: z.string().max(60).optional(), fuel_type_en: z.string().max(60).optional(),
  headline_fr: z.string().max(200).optional(), headline_en: z.string().max(200).optional(),
  description_fr: z.string().max(10000).optional(), description_en: z.string().max(10000).optional(),
  specs: z.array(z.object({ label: bilingual, value: bilingual })).max(60),
  features: z.array(bilingual).max(60),
});

export async function saveVehicle(_: ActionResult<{ id: string }> | null, form: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const g = (k: string) => (form.get(k) as string | null) ?? undefined;
    const daily = parseMoneyToCents(form.get("daily_rate"));
    const deposit = parseMoneyToCents(form.get("deposit"));
    const weekly = parseMoneyToCents(form.get("weekly_rate"));
    const monthly = parseMoneyToCents(form.get("monthly_rate"));
    if (!daily || daily <= 0 || deposit == null) return { ok: false, error: "invalid_money" };
    let specs: unknown = [];
    let features: unknown = [];
    try {
      specs = JSON.parse(g("specs") || "[]");
      features = JSON.parse(g("features") || "[]");
    } catch {
      return { ok: false, error: "invalid_json" };
    }
    const parsed = vehicleSchema.safeParse({
      id: g("id") || undefined, slug: g("slug"), make: g("make"), model: g("model"), trim: g("trim"),
      year: g("year") ?? "", seats: g("seats") ?? "", mileage_km_per_day: g("mileage_km_per_day") ?? "",
      min_days: g("min_days"), status: g("status"), is_published: form.get("is_published") === "on",
      transmission_fr: g("transmission_fr"), transmission_en: g("transmission_en"),
      fuel_type_fr: g("fuel_type_fr"), fuel_type_en: g("fuel_type_en"),
      headline_fr: g("headline_fr"), headline_en: g("headline_en"),
      description_fr: g("description_fr"), description_en: g("description_en"),
      specs, features,
    });
    if (!parsed.success) return { ok: false, error: `invalid:${parsed.error.issues[0]?.path.join(".")}` };
    const { id, ...v } = parsed.data;
    const row = { ...v, year: v.year ?? null, seats: v.seats ?? null, mileage_km_per_day: v.mileage_km_per_day ?? null, daily_rate_cents: daily, deposit_cents: deposit, weekly_rate_cents: weekly, monthly_rate_cents: monthly };

    if (id) {
      const { data: before } = await db.from("vehicles").select("*").eq("id", id).single();
      const { error } = await db.from("vehicles").update(row).eq("id", id);
      if (error) return { ok: false, error: error.code === "23505" ? "slug_taken" : "db_error" };
      const changed = Object.fromEntries(Object.entries(row).filter(([k, val]) => JSON.stringify(before?.[k]) !== JSON.stringify(val)).map(([k, val]) => [k, { from: before?.[k], to: val }]));
      await audit(user, "vehicle.update", "vehicle", id, { changed });
      revalidatePath("/", "layout");
      return { ok: true, data: { id } };
    }
    const { data, error } = await db.from("vehicles").insert(row).select("id").single();
    if (error || !data) return { ok: false, error: error?.code === "23505" ? "slug_taken" : "db_error" };
    await audit(user, "vehicle.create", "vehicle", data.id, { slug: row.slug });
    revalidatePath("/", "layout");
    return { ok: true, data: { id: data.id } };
  });
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export async function uploadVehicleImage(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const vehicleId = z.uuid().parse(form.get("vehicle_id"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "no_file" };
    if (!IMAGE_TYPES.includes(file.type)) return { ok: false, error: "bad_type" };
    if (file.size > 15 * 1024 * 1024) return { ok: false, error: "too_large" };
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${vehicleId}/${crypto.randomUUID()}.${ext}`;
    const up = await db.storage.from("vehicle-media").upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) return { ok: false, error: "upload_failed" };
    const { data: pub } = db.storage.from("vehicle-media").getPublicUrl(path);
    const { count } = await db.from("vehicle_images").select("id", { count: "exact", head: true }).eq("vehicle_id", vehicleId);
    const { error } = await db.from("vehicle_images").insert({
      vehicle_id: vehicleId,
      storage_path: path,
      public_url: pub.publicUrl,
      alt_fr: String(form.get("alt_fr") ?? "").slice(0, 200) || null,
      alt_en: String(form.get("alt_en") ?? "").slice(0, 200) || null,
      category: z.enum(["exterior", "interior", "dashboard", "seats", "wheels", "rear", "front", "side", "performance", "other"]).catch("exterior").parse(form.get("category")),
      sort_order: count ?? 0,
    });
    if (error) {
      await db.storage.from("vehicle-media").remove([path]);
      return { ok: false, error: "db_error" };
    }
    await audit(user, "vehicle.image_upload", "vehicle", vehicleId, { path });
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

export async function deleteVehicleImage(imageId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: img } = await db.from("vehicle_images").select("id, vehicle_id, storage_path").eq("id", z.uuid().parse(imageId)).single();
    if (!img) return { ok: false, error: "not_found" };
    await db.storage.from("vehicle-media").remove([img.storage_path]);
    await db.from("vehicle_images").delete().eq("id", img.id);
    await audit(user, "vehicle.image_delete", "vehicle", img.vehicle_id, { path: img.storage_path });
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

export async function moveVehicleImage(imageId: string, direction: -1 | 1): Promise<ActionResult> {
  return runAction(async () => {
    const { db } = await staffContext();
    const { data: img } = await db.from("vehicle_images").select("id, vehicle_id").eq("id", z.uuid().parse(imageId)).single();
    if (!img) return { ok: false, error: "not_found" };
    const { data: all } = await db.from("vehicle_images").select("id, sort_order").eq("vehicle_id", img.vehicle_id).order("sort_order");
    const list = all ?? [];
    const i = list.findIndex((x) => x.id === imageId);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= list.length) return { ok: true };
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((x, idx) => db.from("vehicle_images").update({ sort_order: idx }).eq("id", x.id)));
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

const maintenanceSchema = z.object({
  vehicle_id: z.uuid(),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
  kind: z.enum(["maintenance", "unavailable"]),
  reason: z.string().max(300).optional(),
});

export async function addMaintenanceBlock(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { localToUtc } = await import("@/lib/availability");
    const start = localToUtc(String(form.get("start_date")), String(form.get("start_time") || "00:00"));
    const end = localToUtc(String(form.get("end_date")), String(form.get("end_time") || "23:59"));
    if (!start || !end || end <= start) return { ok: false, error: "invalid_dates" };
    const parsed = maintenanceSchema.safeParse({ vehicle_id: form.get("vehicle_id"), starts_at: start.toISOString(), ends_at: end.toISOString(), kind: form.get("kind"), reason: form.get("reason") || undefined });
    if (!parsed.success) return { ok: false, error: "invalid" };
    const { data, error } = await db.from("maintenance_blocks").insert({ ...parsed.data, created_by: user.id }).select("id").single();
    if (error) return { ok: false, error: error.code === "23P01" ? "overlap" : "db_error" };
    await audit(user, "maintenance.create", "vehicle", parsed.data.vehicle_id, { block: data?.id, ...parsed.data });
    revalidatePath(`/[locale]/admin`, "layout");
    return { ok: true };
  });
}

export async function deleteMaintenanceBlock(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data } = await db.from("maintenance_blocks").delete().eq("id", z.uuid().parse(id)).select("vehicle_id, starts_at, ends_at").single();
    await audit(user, "maintenance.delete", "vehicle", data?.vehicle_id ?? null, { id, ...data });
    revalidatePath(`/[locale]/admin`, "layout");
    return { ok: true };
  });
}
