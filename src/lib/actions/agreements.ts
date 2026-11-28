"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createAgreementFor } from "@/lib/agreement-server";
import { consentText, sameName } from "@/lib/agreement";

const id = z.uuid();
/** signatures.ip_address is inet: store only a syntactically valid address. */
const inet = (ip: string) => (z.union([z.ipv4(), z.ipv6()]).safeParse(ip).success ? ip : null);

function done(reservationId: string) {
  revalidatePath(`/[locale]/admin/reservations/${reservationId}`, "page");
  revalidatePath(`/[locale]/account/reservations/${reservationId}`, "layout");
}

/** Staff: (re)generate the agreement from the active template. */
export async function generateAgreement(reservationId: string): Promise<ActionResult<{ missing: string[] }>> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: r } = await db.from("reservations").select("id, status").eq("id", id.parse(reservationId)).single();
    if (!r) return { ok: false, error: "not_found" };
    if (!["pending_approval", "pending_payment", "confirmed"].includes(r.status)) return { ok: false, error: "invalid_status" };
    const res = await createAgreementFor(db, r.id);
    if (!res.ok) return { ok: false, error: res.error };
    await audit(user, "agreement.generate", "reservation", r.id, { agreement_id: res.agreementId, missing: res.missing });
    done(r.id);
    return { ok: true, data: { missing: res.missing }, message: res.missing.length ? res.missing.join(", ") : undefined };
  });
}

/** Staff: void an agreement (including a signed one) with a reason. The renter must then sign a new one. */
export async function voidAgreement(agreementId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const why = z.string().trim().min(10).max(1000).safeParse(reason);
    if (!why.success) return { ok: false, error: "reason_required" };
    const { data: a } = await db.from("rental_agreements").select("id, status, reservation_id").eq("id", id.parse(agreementId)).single();
    if (!a || a.status === "void") return { ok: false, error: "not_found" };
    await db.from("rental_agreements").update({ status: "void" }).eq("id", a.id);
    await audit(user, "agreement.void", "reservation", a.reservation_id, { agreement_id: a.id, previous_status: a.status, reason: why.data });
    done(a.reservation_id);
    return { ok: true };
  });
}

/** Staff counter-signature (optional). Recorded the same way as the renter's. */
export async function countersignAgreement(agreementId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user, db } = await staffContext();
    const { data: a } = await db.from("rental_agreements").select("id, status, reservation_id, content_hash").eq("id", id.parse(agreementId)).single();
    if (!a || a.status !== "signed") return { ok: false, error: "not_signed" };
    const h = await headers();
    const name = user.fullName || user.email;
    const { error } = await db.from("signatures").insert({
      agreement_id: a.id, signer_role: "staff", signer_name: name, signer_email: user.email, signer_profile_id: user.id,
      language_signed: "fr", consent_text: consentText("fr", name, a.content_hash), content_hash: a.content_hash,
      ip_address: inet(await clientIp()), user_agent: h.get("user-agent")?.slice(0, 400) ?? null,
    });
    if (error) return { ok: false, error: error.code === "23505" ? "already_signed" : "db_error" };
    await audit(user, "agreement.countersign", "reservation", a.reservation_id, { agreement_id: a.id });
    done(a.reservation_id);
    return { ok: true };
  });
}

export type SignState = { ok: true } | { ok: false; error: string } | null;

/** Renter e-signature: typed full name + explicit consent, bound to the exact content hash they were shown. */
export async function signAgreement(_: SignState, form: FormData): Promise<SignState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "unauthenticated" };
  const ip = await clientIp();
  const rl = await rateLimit(`sign:${user.id}:${ip}`, 10, 3600);
  if (!rl.ok) return { ok: false, error: "rate_limited" };
  const parsed = z
    .object({
      agreementId: z.uuid(),
      hash: z.string().regex(/^[0-9a-f]{64}$/),
      name: z.string().trim().min(3).max(120),
      language: z.enum(["fr", "en"]),
      consent: z.literal("on"),
      read: z.literal("on"),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const db = createSupabaseAdmin();
  if (!db) return { ok: false, error: "not_configured" };
  const { data: a } = await db
    .from("rental_agreements")
    .select("id, status, content_hash, reservation_id, reservations!inner(status, customer_id, customers!inner(profile_id, full_name, email))")
    .eq("id", v.agreementId)
    .single();
  const r = (Array.isArray(a?.reservations) ? a.reservations[0] : a?.reservations) as { status: string; customers: { profile_id: string; full_name: string | null; email: string } | { profile_id: string; full_name: string | null; email: string }[] } | undefined;
  const c = r ? (Array.isArray(r.customers) ? r.customers[0] : r.customers) : undefined;
  if (!a || !r || !c || c.profile_id !== user.id) return { ok: false, error: "not_found" };
  if (a.status !== "sent") return { ok: false, error: a.status === "signed" ? "already_signed" : "not_available" };
  if (!["pending_payment", "confirmed"].includes(r.status)) return { ok: false, error: "not_available" };
  // The renter signs what they were shown; if staff regenerated it meanwhile, the hash no longer matches.
  if (a.content_hash !== v.hash) return { ok: false, error: "changed" };
  if (!c.full_name || !sameName(v.name, c.full_name)) return { ok: false, error: "name_mismatch" };

  const h = await headers();
  const { error } = await db.from("signatures").insert({
    agreement_id: a.id, signer_role: "renter", signer_name: v.name, signer_email: c.email, signer_profile_id: user.id,
    language_signed: v.language, consent_text: consentText(v.language, v.name, a.content_hash), content_hash: a.content_hash,
    ip_address: inet(ip), user_agent: h.get("user-agent")?.slice(0, 400) ?? null,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "already_signed" : "db_error" };
  await db.from("rental_agreements").update({ status: "signed" }).eq("id", a.id).eq("status", "sent");
  await audit(user, "agreement.sign", "reservation", a.reservation_id, { agreement_id: a.id, hash: a.content_hash, language: v.language });
  done(a.reservation_id);
  return { ok: true };
}
