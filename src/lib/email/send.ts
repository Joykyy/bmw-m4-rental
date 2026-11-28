import "server-only";
import { Resend } from "resend";
import { integrations } from "@/lib/env";

let client: Resend | null = null;

export interface SendResult {
  sent: boolean;
  id?: string;
  error?: string;
}

/**
 * Sends a transactional email through Resend. When Resend is not configured
 * the email is NOT sent and the result says so; callers record that honestly.
 */
export async function sendEmail(opts: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string; idempotencyKey?: string }): Promise<SendResult> {
  if (!integrations.email) return { sent: false, error: "email_not_configured" };
  client ??= new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await client.emails.send(
    { from: process.env.EMAIL_FROM!, to: opts.to, subject: opts.subject, html: opts.html, text: opts.text, replyTo: opts.replyTo },
    opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : undefined,
  );
  if (error) return { sent: false, error: error.message };
  return { sent: true, id: data?.id };
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
