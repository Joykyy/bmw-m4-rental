import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { formatDateTime, formatMoney } from "@/lib/format";
import { getSettings } from "@/lib/data/settings";
import { renderEmail, type TemplateKey } from "./templates";
import { sendEmail } from "./send";

/**
 * Sends a templated email about a reservation in the renter's language and
 * records the outcome in `notifications` (sent / failed / skipped). Never
 * throws: a failed email must not undo a completed business action.
 */
export async function notifyReservation(
  key: TemplateKey,
  reservationId: string,
  opts: { amountCents?: number; reason?: string | null; extra?: string | null; idempotencyKey?: string; toAdmin?: boolean } = {},
) {
  try {
    const db = createSupabaseAdmin();
    if (!db) return;
    const { data: r } = await db
      .from("reservations")
      .select("id, reference, locale, pickup_at, return_at, customer_id, customers(full_name, email), reservation_pricing(rental_total_cents)")
      .eq("id", reservationId)
      .single();
    if (!r) return;
    const customer = (Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null; email: string } | null;
    const pricing = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { rental_total_cents: number } | null;
    const settings = await getSettings();
    const lang = (opts.toAdmin ? "fr" : r.locale) as "fr" | "en";
    const to = opts.toAdmin ? process.env.ADMIN_NOTIFICATION_EMAIL : customer?.email;
    if (!to) return;
    const amount = opts.amountCents ?? pricing?.rental_total_cents;
    const link = opts.toAdmin ? `${env.siteUrl}/${lang}/admin/reservations/${r.id}` : `${env.siteUrl}/${lang}/account/reservations/${r.id}`;
    const email = renderEmail(key, lang, {
      name: opts.toAdmin ? customer?.full_name : customer?.full_name?.split(" ")[0],
      reference: r.reference,
      pickup: formatDateTime(r.pickup_at, lang, "PPP p"),
      return: formatDateTime(r.return_at, lang, "PPP p"),
      amount: amount != null ? formatMoney(amount, lang, { decimals: true }) : undefined,
      reason: opts.reason,
      extra: opts.extra,
      link,
      businessName: settings.business.name || "M4 Montréal",
    });
    const idem = opts.idempotencyKey ?? null;
    if (idem) {
      const { data: existing } = await db.from("notifications").select("id").eq("idempotency_key", idem).maybeSingle();
      if (existing) return;
    }
    const res = await sendEmail({ to, subject: email.subject, html: email.html, text: email.text, idempotencyKey: idem ?? undefined });
    await db.from("notifications").insert({
      customer_id: opts.toAdmin ? null : r.customer_id,
      reservation_id: r.id,
      template: key,
      locale: lang,
      to_email: to,
      subject: email.subject,
      status: res.sent ? "sent" : res.error === "email_not_configured" ? "skipped" : "failed",
      provider_id: res.id ?? null,
      error: res.error ?? null,
      idempotency_key: idem,
    });
  } catch (e) {
    console.error("notifyReservation failed", key, e);
  }
}

/** Customer-level notification without a reservation (e.g. document review). */
export async function notifyCustomer(key: TemplateKey, customerId: string, opts: { reason?: string | null; idempotencyKey?: string; reservationId?: string } = {}) {
  try {
    const db = createSupabaseAdmin();
    if (!db) return;
    if (opts.idempotencyKey) {
      const { data: existing } = await db.from("notifications").select("id").eq("idempotency_key", opts.idempotencyKey).maybeSingle();
      if (existing) return;
    }
    const { data: c } = await db.from("customers").select("id, full_name, email, profiles(locale)").eq("id", customerId).single();
    if (!c) return;
    const profile = (Array.isArray(c.profiles) ? c.profiles[0] : c.profiles) as { locale: string } | null;
    const lang = (profile?.locale === "en" ? "en" : "fr") as "fr" | "en";
    const settings = await getSettings();
    const email = renderEmail(key, lang, { name: c.full_name?.split(" ")[0], reason: opts.reason, link: `${env.siteUrl}/${lang}/account/documents`, businessName: settings.business.name || "M4 Montréal" });
    const res = await sendEmail({ to: c.email, subject: email.subject, html: email.html, text: email.text });
    await db.from("notifications").insert({ customer_id: c.id, reservation_id: opts.reservationId ?? null, idempotency_key: opts.idempotencyKey ?? null, template: key, locale: lang, to_email: c.email, subject: email.subject, status: res.sent ? "sent" : res.error === "email_not_configured" ? "skipped" : "failed", provider_id: res.id ?? null, error: res.error ?? null });
  } catch (e) {
    console.error("notifyCustomer failed", key, e);
  }
}
