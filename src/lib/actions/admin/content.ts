"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { getAllSettings } from "@/lib/data/admin-settings";
import { defaultFaq } from "@/lib/content-defaults";

const id = z.uuid();
const refresh = () => revalidatePath("/", "layout");

// ─── FAQ ────────────────────────────────────────────────────────────────
const faqSchema = z.object({
  id: z.uuid().optional(),
  category: z.string().trim().min(1).max(40).default("general"),
  question_fr: z.string().trim().min(3).max(300),
  question_en: z.string().trim().min(3).max(300),
  answer_fr: z.string().trim().min(3).max(5000),
  answer_en: z.string().trim().min(3).max(5000),
  sort_order: z.coerce.number().int().min(0).max(10000).default(0),
  is_published: z.boolean().default(true),
});

export async function saveFaqItem(input: z.input<typeof faqSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const p = faqSchema.safeParse(input);
    if (!p.success) return { ok: false, error: "invalid" };
    const { id: itemId, ...row } = p.data;
    const { data, error } = itemId ? await db.from("faq_items").update(row).eq("id", itemId).select("id").single() : await db.from("faq_items").insert(row).select("id").single();
    if (error || !data) return { ok: false, error: "db_error" };
    await audit(user, itemId ? "faq.update" : "faq.create", "faq_item", data.id, {});
    refresh();
    return { ok: true };
  });
}

export async function deleteFaqItem(itemId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    await db.from("faq_items").delete().eq("id", id.parse(itemId));
    await audit(user, "faq.delete", "faq_item", itemId, {});
    refresh();
    return { ok: true };
  });
}

/** Copies the built-in FAQ into the database so it can be edited. Only when the table is empty. */
export async function importDefaultFaq(): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { count } = await db.from("faq_items").select("id", { count: "exact", head: true });
    if ((count ?? 0) > 0) return { ok: false, error: "not_empty" };
    const items = defaultFaq(await getAllSettings(), null);
    const { error } = await db.from("faq_items").insert(items.map((f, i) => ({ category: f.category, question_fr: f.question.fr, question_en: f.question.en, answer_fr: f.answer.fr, answer_en: f.answer.en, sort_order: i * 10 })));
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "faq.import_defaults", "faq_item", null, { count: items.length });
    refresh();
    return { ok: true };
  });
}

// ─── Pages ──────────────────────────────────────────────────────────────
export async function saveContentPage(slug: string, bodyFr: string, bodyEn: string, legalReviewed: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const s = z.enum(["policies", "privacy", "terms", "about"]).parse(slug);
    const fr = z.string().max(100_000).parse(bodyFr);
    const en = z.string().max(100_000).parse(bodyEn);
    // Only the owner can mark a page as legally reviewed; any edit by an admin resets the flag.
    const reviewed = legalReviewed && user.role === "owner";
    const { error } = await db.from("content_pages").upsert({ slug: s, body_fr: fr, body_en: en, legal_reviewed: reviewed, updated_at: new Date().toISOString(), updated_by: user.id });
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "content_page.update", "content_page", null, { slug: s, legal_reviewed: reviewed });
    refresh();
    return { ok: true };
  });
}

// ─── Testimonials ───────────────────────────────────────────────────────
const testimonialSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  body: z.string().trim().min(10).max(1500),
  language: z.enum(["fr", "en"]),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  rented_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reservation_id: z.uuid().optional(),
  consent_to_publish: z.literal(true),
  genuine: z.literal(true),
});

/** Records a real review received from a renter. Staff must confirm it is genuine and that the renter consented. */
export async function createTestimonial(input: z.input<typeof testimonialSchema>): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const p = testimonialSchema.safeParse(input);
    if (!p.success) return { ok: false, error: "invalid" };
    const row = { ...p.data, genuine: undefined };
    delete row.genuine;
    let customerId: string | null = null;
    if (row.reservation_id) {
      const { data: r } = await db.from("reservations").select("customer_id, status").eq("id", row.reservation_id).single();
      if (!r || r.status !== "completed") return { ok: false, error: "reservation_not_completed" };
      customerId = r.customer_id;
    }
    const { data, error } = await db.from("testimonials").insert({ ...row, customer_id: customerId, status: "pending" }).select("id").single();
    if (error || !data) return { ok: false, error: "db_error" };
    await audit(user, "testimonial.create", "testimonial", data.id, { reservation_id: row.reservation_id ?? null });
    refresh();
    return { ok: true };
  });
}

export async function setTestimonialStatus(testimonialId: string, status: "approved" | "rejected" | "pending"): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const s = z.enum(["approved", "rejected", "pending"]).parse(status);
    const { error } = await db.from("testimonials").update({ status: s }).eq("id", id.parse(testimonialId));
    if (error) return { ok: false, error: error.code === "23514" ? "no_consent" : "db_error" };
    await audit(user, `testimonial.${s}`, "testimonial", testimonialId, {});
    refresh();
    return { ok: true };
  });
}

// ─── Agreement templates ────────────────────────────────────────────────
/** Saves a new template version (inactive). Existing versions are never edited, so signed agreements stay traceable. */
export async function createTemplateVersion(bodyFr: string, bodyEn: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const fr = z.string().trim().min(50).max(200_000).safeParse(bodyFr);
    const en = z.string().trim().min(50).max(200_000).safeParse(bodyEn);
    if (!fr.success || !en.success) return { ok: false, error: "invalid" };
    const { data: last } = await db.from("agreement_templates").select("version").eq("name", "standard").order("version", { ascending: false }).limit(1).maybeSingle();
    const version = (last?.version ?? 0) + 1;
    const { data, error } = await db.from("agreement_templates").insert({ name: "standard", version, body_fr: fr.data, body_en: en.data, is_active: false, legal_reviewed: false, created_by: user.id }).select("id").single();
    if (error || !data) return { ok: false, error: "db_error" };
    await audit(user, "agreement_template.create", "agreement_template", data.id, { version });
    revalidatePath("/[locale]/admin/content", "page");
    return { ok: true };
  });
}

export async function activateTemplate(templateId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext({ ownerOnly: true });
    const { data: tpl } = await db.from("agreement_templates").select("id, name, version").eq("id", id.parse(templateId)).single();
    if (!tpl) return { ok: false, error: "not_found" };
    await db.from("agreement_templates").update({ is_active: false }).eq("name", tpl.name).eq("is_active", true);
    const { error } = await db.from("agreement_templates").update({ is_active: true }).eq("id", tpl.id);
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "agreement_template.activate", "agreement_template", tpl.id, { version: tpl.version });
    revalidatePath("/[locale]/admin/content", "page");
    return { ok: true };
  });
}

/** Owner attests a lawyer reviewed this exact version. The platform itself makes no compliance claim. */
export async function markTemplateReviewed(templateId: string, note: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext({ ownerOnly: true });
    const n = z.string().trim().min(5).max(500).safeParse(note);
    if (!n.success) return { ok: false, error: "reason_required" };
    const { error } = await db.from("agreement_templates").update({ legal_reviewed: true }).eq("id", id.parse(templateId));
    if (error) return { ok: false, error: "db_error" };
    await audit(user, "agreement_template.legal_reviewed", "agreement_template", templateId, { note: n.data });
    revalidatePath("/[locale]/admin/content", "page");
    return { ok: true };
  });
}

// ─── Contact messages ───────────────────────────────────────────────────
export async function markMessageHandled(messageId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    await db.from("contact_messages").update({ handled_at: new Date().toISOString() }).eq("id", id.parse(messageId));
    await audit(user, "contact_message.handled", "contact_message", messageId, {});
    revalidatePath("/[locale]/admin/content", "page");
    return { ok: true };
  });
}
