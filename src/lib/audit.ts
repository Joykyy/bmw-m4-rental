import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { clientIp } from "@/lib/rate-limit";
import type { SessionUser } from "@/lib/auth";

/** Append-only audit trail for every administrative or financial action. */
export async function audit(actor: SessionUser | null, action: string, entityType: string, entityId: string | null, details: Record<string, unknown> = {}) {
  const sb = createSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from("audit_logs").insert({
    actor_id: actor?.id ?? null,
    actor_email: actor?.email ?? null,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
    ip_address: await clientIp().catch(() => null),
  });
  if (error) console.error("audit log failed", action, error.message);
}
