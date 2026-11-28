import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { AdminPage, DataTable } from "@/components/admin/ui";
import { Badge, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { incidentStatusLabels, incidentTone } from "@/lib/status-ui";

export default async function IncidentsAdmin({ params }: PageProps<"/[locale]/admin/incidents">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const { data } = await db.from("incidents").select("id, reference, type, status, proposed_charge_cents, charged_cents, created_at, reservations(reference), customers(full_name)").order("created_at", { ascending: false }).limit(300);
  const labels = incidentStatusLabels(locale);
  return (
    <AdminPage title={t("Incidents", "Incidents")} actions={<ButtonLink href={`/${locale}/admin/incidents/new`} size="sm">{t("Nouvel incident", "New incident")}</ButtonLink>}
      description={t("Chaque frais suit les mêmes étapes : preuves, base confirmée, locataire avisé et entendu, approbation, puis prélèvement confirmé par Stripe.", "Every charge follows the same steps: evidence, confirmed basis, renter notified and heard, approval, then a capture confirmed by Stripe.")}>
      <DataTable head={[t("Incident", "Incident"), t("Réservation", "Reservation"), t("Frais proposés", "Proposed"), t("Prélevé", "Charged"), t("Statut", "Status")]} empty={!data?.length ? <EmptyState title={t("Aucun incident.", "No incidents.")} /> : undefined}>
        {(data ?? []).map((i) => {
          const r = (Array.isArray(i.reservations) ? i.reservations[0] : i.reservations) as { reference: string } | null;
          const c = (Array.isArray(i.customers) ? i.customers[0] : i.customers) as { full_name: string | null } | null;
          return (
            <tr key={i.id} className="hover:bg-graphite/40">
              <td><Link href={`/${locale}/admin/incidents/${i.id}`} className="font-mono text-xs text-paper hover:underline">{i.reference}</Link><span className="block text-xs text-silver">{i.type} · {formatDateTime(i.created_at, locale, "PP")}</span></td>
              <td data-label={t("Réservation", "Reservation")} className="text-xs">{r?.reference}<span className="block text-silver">{c?.full_name}</span></td>
              <td data-label={t("Frais proposés", "Proposed")} className="tabular-nums">{i.proposed_charge_cents != null ? formatMoney(i.proposed_charge_cents, locale, { decimals: true }) : "—"}</td>
              <td data-label={t("Prélevé", "Charged")} className="tabular-nums">{i.charged_cents > 0 ? formatMoney(i.charged_cents, locale, { decimals: true }) : "—"}</td>
              <td data-label={t("Statut", "Status")}><Badge tone={incidentTone(i.status)}>{labels[i.status] ?? i.status}</Badge></td>
            </tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
