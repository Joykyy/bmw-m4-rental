import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  fullName: string | null;
}

/** Always verifies the JWT with Supabase (getUser), never trusts the cookie alone. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const sb = await createSupabaseServer();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await sb.from("profiles").select("role, full_name").eq("id", data.user.id).maybeSingle();
  return { id: data.user.id, email: data.user.email ?? "", role: (profile?.role as Role) ?? "customer", fullName: profile?.full_name ?? null };
});

export const isStaff = (u: SessionUser | null) => u?.role === "owner" || u?.role === "admin";

export async function requireUser(locale: string, next?: string) {
  const user = await getSessionUser();
  if (!user) redirect(`/${locale}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

export async function requireStaff(locale: string) {
  const user = await requireUser(locale, `/${locale}/admin`);
  if (!isStaff(user)) redirect(`/${locale}/account`);
  return user;
}

export async function requireOwner(locale: string) {
  const user = await requireStaff(locale);
  if (user.role !== "owner") redirect(`/${locale}/admin`);
  return user;
}
