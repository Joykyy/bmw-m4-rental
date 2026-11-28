import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

/** Email confirmation / password recovery: exchanges the one-time code for a session. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/fr/account";
  const safe = /^\/(fr|en)(\/[^/\\][^\\]*)?$/.test(next) ? next : "/fr/account";
  const sb = await createSupabaseServer();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safe, url.origin));
  }
  return NextResponse.redirect(new URL(`${safe.slice(0, 3)}/login?error=link`, url.origin));
}
