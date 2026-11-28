import "server-only";
import { getSessionUser, isStaff, type SessionUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";

export class AuthError extends Error {}

/**
 * Every admin server action starts here: verifies the session with Supabase,
 * checks the role, and only then hands out the service-role client.
 */
export async function staffContext(opts: { ownerOnly?: boolean } = {}) {
  const user = await getSessionUser();
  if (!user || !isStaff(user)) throw new AuthError("forbidden");
  if (opts.ownerOnly && user.role !== "owner") throw new AuthError("owner_only");
  const db = createSupabaseAdmin();
  if (!db) throw new AuthError("not_configured");
  return { user, db };
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

export async function runAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "unexpected" };
  }
}

export type { SessionUser };
