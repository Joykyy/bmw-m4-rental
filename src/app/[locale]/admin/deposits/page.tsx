import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { nowMs } from "@/lib/clock";
import { AdminPage, DataTable, Panel, Stat } from "@/components/admin/ui";
import { Badge, EmptyState, Notice } from "@/components/ui/misc";

type Row = { id: string; status: string; amount_requested_cents: number; amount_authorized_cents: number; amount_captured_cents: number; capture_before: string | null; extended_authorization: boolean | null; authorized_at: string | null; reservations: unknown };
type Res = { id: string; reference: string; status: string; pickup_at: string; return_at: string; customers: unknown };

export default async function DepositsAdmin({ params }: PageProps<"/[locale]/admin/deposits">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const settings = await getAllSettings();
  const now = nowMs();
  const soon = new Date(now + Math.max(settings.booking.depositHoldWindowHours, 48) * 3600_000).toISOString();
  const [{ data: deposits }, { data: upcoming }] = await Promise.all([
    db.from("deposit_authorizations").select("id, status, amount_requested_cents, amount_authorized_cents, amount_captured_cents, capture_before, extended_authorization, authorized_at, reservations(id, reference, status, pickup_at, return_at, customers(full_name, email))").order("created_at", { ascending: false }).limit(300),
    db.from("reservations").select("id, reference, status, pickup_at, return_at, customers(full_name, email), deposit_authorizations(status), reservation_pricing(deposit_cents)").eq("status", "confirmed").lte("pickup_at", soon).order("pickup_at"),
  ]);
  const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T;
  const rows = (deposits ?? []) as Row[];
  const held = rows.filter((d) => d.status === "authorized");
  const buffer = settings.booking.inspectionBufferHours * 3600_000;
  const atRisk = held.filter((d) => {
    const r = one<Res>(d.reservations);
    return d.capture_before && r && new Date(d.capture_before).getTime() < new Date(r.return_at).getTime() + buffer;
  });
  const expiringSoon = held.filter((d) => d.capture_before && new Date(d.capture_before).getTime() - now < 48 * 3600_000);
  const missing = (upcoming ?? []).filter((r) => {
    const deps = (r.deposit_authorizations ?? []) as { status: string }[];
    const p = one<{ deposit_cents: number } | null>(r.reservation_pricing);
    return (p?.deposit_cents ?? 0) > 0 && !deps.some((d) => ["authorized", "partially_captured", "fully_captured"].includes(d.status));
  });
  const statusLabel = (s: string) => ({ pending_authorization: t("En attente", "Pending"), authorized: t("Autorisé", "Authorized"), authorization_failed: t("Échoué", "Failed"), partially_captured: t("Prélevé en partie", "Partially captured"), fully_captured: t("Prélevé", "Captured"), released: t("Libéré", "Released"), expired: t("Expiré", "Expired"), under_review: t("En examen", "Under review"), not_required: t("Non requis", "Not required") })[s] ?? s;

  return (
    <AdminPage title={t("Dépôts de garantie", "Security deposits")} description={t("Préautorisations sur carte (manual capture). Elles ne sont pas des paiements. Les statuts proviennent uniquement de Stripe.", "Card authorization holds (manual capture). They are not payments. Statuses come only from Stripe.")}>
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t("Préautorisations actives", "Active holds")} value={held.length} hint={formatMoney(held.reduce((s, d) => s + d.amount_authorized_cents, 0), locale)} />
        <Stat label={t("Expirent dans 48 h", "Expire within 48 h")} value={expiringSoon.length} tone={expiringSoon.length ? "warn" : undefined} />
        <Stat label={t("Expirent avant l'inspection", "Expire before inspection")} value={atRisk.length} tone={atRisk.length ? "danger" : undefined} />
        <Stat label={t("Prises en charge sans dépôt", "Pickups without deposit")} value={missing.length} tone={missing.length ? "warn" : undefined} />
      </div>
      {atRisk.length > 0 && <Notice tone="danger" className="mb-6">{t("Certaines préautorisations expirent avant la fin du retour et de l'inspection. Après expiration, aucun prélèvement n'est possible : planifiez l'inspection en conséquence.", "Some holds expire before return and inspection are complete. After expiry nothing can be captured: plan the inspection accordingly.")}</Notice>}

      {missing.length > 0 && (
        <Panel title={t("Prises en charge à venir sans dépôt autorisé", "Upcoming pickups without an authorized deposit")} className="mb-8">
          <ul className="divide-y divide-line text-sm">
            {missing.map((r) => {
              const c = one<{ full_name: string | null; email: string }>(r.customers);
              return <li key={r.id} className="flex flex-wrap justify-between gap-3 py-2.5"><Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link><span className="text-silver">{c?.full_name || c?.email}</span><span className="text-xs text-silver">{formatDateTime(r.pickup_at, locale, "PPP p")}</span></li>;
            })}
          </ul>
        </Panel>
      )}

      <DataTable head={[t("Réservation", "Reservation"), t("Montant", "Amount"), t("Prélevable jusqu'au", "Capturable until"), t("Retour", "Return"), t("Statut", "Status")]} empty={!rows.length ? <EmptyState title={t("Aucun dépôt.", "No deposits.")} /> : undefined}>
        {rows.map((d) => {
          const r = one<Res>(d.reservations);
          const c = r ? one<{ full_name: string | null; email: string }>(r.customers) : null;
          const risky = atRisk.includes(d);
          return (
            <tr key={d.id} className="hover:bg-graphite/40">
              <td>{r && <Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link>}<span className="block text-xs text-silver">{c?.full_name || c?.email}</span></td>
              <td data-label={t("Montant", "Amount")} className="tabular-nums">{formatMoney(d.amount_authorized_cents || d.amount_requested_cents, locale)}{d.amount_captured_cents > 0 && <span className="block text-xs text-silver">{t("prélevé", "captured")} {formatMoney(d.amount_captured_cents, locale, { decimals: true })}</span>}</td>
              <td data-label={t("Prélevable jusqu'au", "Capturable until")} className={risky ? "text-xs text-danger" : "text-xs"}>{d.capture_before ? formatDateTime(d.capture_before, locale, "PP p") : "—"}{d.extended_authorization && <span className="block text-silver-2">{t("prolongée", "extended")}</span>}</td>
              <td data-label={t("Retour", "Return")} className="text-xs">{r ? formatDateTime(r.return_at, locale, "PP p") : "—"}</td>
              <td data-label={t("Statut", "Status")}><Badge tone={d.status === "authorized" ? "ok" : d.status === "authorization_failed" || d.status === "expired" ? "danger" : "neutral"}>{statusLabel(d.status)}</Badge></td>
            </tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
