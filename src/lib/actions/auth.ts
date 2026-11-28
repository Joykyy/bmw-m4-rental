"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServer } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export type AuthState = { status: "idle" | "error" | "check_email" | "not_configured" | "rate_limited"; message?: string };

const locale = z.enum(["fr", "en"]);
const safeNext = (next: unknown, l: string) => {
  const n = typeof next === "string" ? next : "";
  // Only same-site relative paths; blocks open redirects like //evil.com.
  return /^\/(fr|en)\/[^/\\]/.test(n) || /^\/(fr|en)$/.test(n) ? n : `/${l}/account`;
};

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const l = locale.catch("fr").parse(form.get("locale"));
  const parsed = z.object({ email: z.email(), password: z.string().min(1) }).safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { status: "error", message: "invalid" };
  const rl = await rateLimit(`login:${await clientIp()}`, 10, 600);
  if (!rl.ok) return { status: "rate_limited" };
  const sb = await createSupabaseServer();
  if (!sb) return { status: "not_configured" };
  const { error } = await sb.auth.signInWithPassword(parsed.data);
  if (error) return { status: "error", message: "credentials" };
  redirect(safeNext(form.get("next"), l));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const l = locale.catch("fr").parse(form.get("locale"));
  const parsed = z
    .object({ fullName: z.string().trim().min(2).max(120), email: z.email(), password: z.string().min(10).max(128), consent: z.literal("on") })
    .safeParse({ fullName: form.get("fullName"), email: form.get("email"), password: form.get("password"), consent: form.get("consent") });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.path[0] === "password" ? "password" : "invalid" };
  const rl = await rateLimit(`signup:${await clientIp()}`, 5, 3600);
  if (!rl.ok) return { status: "rate_limited" };
  const sb = await createSupabaseServer();
  if (!sb) return { status: "not_configured" };
  const next = safeNext(form.get("next"), l);
  const { error } = await sb.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName, locale: l },
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  // Same response whether or not the email exists, to avoid account enumeration.
  if (error && !/registered/i.test(error.message)) return { status: "error", message: "generic" };
  return { status: "check_email" };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const l = locale.catch("fr").parse(form.get("locale"));
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { status: "error", message: "invalid" };
  const rl = await rateLimit(`reset:${await clientIp()}`, 5, 3600);
  if (!rl.ok) return { status: "rate_limited" };
  const sb = await createSupabaseServer();
  if (!sb) return { status: "not_configured" };
  await sb.auth.resetPasswordForEmail(email.data, { redirectTo: `${env.siteUrl}/auth/callback?next=/${l}/account/password` });
  return { status: "check_email" };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const l = locale.catch("fr").parse(form.get("locale"));
  const pw = z.string().min(10).max(128).safeParse(form.get("password"));
  if (!pw.success) return { status: "error", message: "password" };
  const sb = await createSupabaseServer();
  if (!sb) return { status: "not_configured" };
  const { error } = await sb.auth.updateUser({ password: pw.data });
  if (error) return { status: "error", message: "generic" };
  redirect(`/${l}/account`);
}

export async function signOut(form: FormData) {
  const l = locale.catch("fr").parse(form.get("locale"));
  const sb = await createSupabaseServer();
  await sb?.auth.signOut();
  redirect(`/${l}`);
}
