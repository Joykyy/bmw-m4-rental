"use server";

import { z } from "zod";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { escapeHtml, sendEmail } from "@/lib/email/send";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(200),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(10).max(5000),
  locale: z.enum(["fr", "en"]),
  // Honeypot: real users never fill this hidden field.
  website: z.string().max(0).optional().or(z.literal("")),
  startedAt: z.coerce.number(),
  turnstileToken: z.string().optional(),
});

export type ContactState = { status: "idle" | "sent" | "error" | "invalid" | "rate_limited" | "not_configured"; fields?: Record<string, string> };

export async function submitContact(_: ContactState, form: FormData): Promise<ContactState> {
  const raw = Object.fromEntries(form.entries());
  const parsed = schema.safeParse({ ...raw, turnstileToken: raw["cf-turnstile-response"] });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] = "invalid";
    // Silently "succeed" for bots that filled the honeypot.
    if (fields.website) return { status: "sent" };
    return { status: "invalid", fields };
  }
  const v = parsed.data;
  // Submissions faster than 3 seconds are almost always automated.
  if (Date.now() - v.startedAt < 3000) return { status: "sent" };

  const ip = await clientIp();
  const rl = await rateLimit(`contact:${ip}`, 5, 3600);
  if (!rl.ok) return { status: "rate_limited" };
  if (!(await verifyTurnstile(v.turnstileToken, ip))) return { status: "invalid", fields: { turnstile: "invalid" } };

  const sb = createSupabaseAdmin();
  if (!sb) return { status: "not_configured" };
  const { error } = await sb.from("contact_messages").insert({ name: v.name, email: v.email, phone: v.phone || null, subject: v.subject, message: v.message, locale: v.locale });
  if (error) return { status: "error" };

  const to = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (to) {
    await sendEmail({
      to,
      replyTo: v.email,
      subject: `[Contact] ${v.subject}`,
      text: `${v.name} <${v.email}> ${v.phone ?? ""}\n\n${v.message}`,
      html: `<p><strong>${escapeHtml(v.name)}</strong> &lt;${escapeHtml(v.email)}&gt; ${escapeHtml(v.phone ?? "")}</p><p style="white-space:pre-wrap">${escapeHtml(v.message)}</p>`,
    });
  }
  return { status: "sent" };
}
