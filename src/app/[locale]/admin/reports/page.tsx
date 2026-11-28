import { notFound } from "next/navigation";
import { TZDate } from "@date-fns/tz";
import { addMonths, startOfMonth } from "date-fns";
import { hasLocale, TIMEZONE, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { nowMs } from "@/lib/clock";
import { monthSummary } from "@/lib/reports";
import { AdminPage, DataTable, Panel, Stat } from "@/components/admin/ui";
import { Notice } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";

export default async function ReportsAdmin({ params }: PageProps<"/[locale]/admin/reports">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const thisMonth = startOfMonth(new TZDate(nowMs(), TIMEZONE));
  const months = Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, -i));
  const from = months[11];
  const [{ data: payments }, { data: reservations }, { data: vehicles }, { data: captures }] = await Promise.all([
    db.from("payments").select("amount_cents, amount_refunded_cents, paid_at, kind").in("status", ["succeeded", "partially_refunded", "refunded"]).gte("paid_at", from.toISOString()),
    db.from("reservations").select("pickup_at, return_at, status").gte("return_at", from.toISOString()),
    db.from("vehicles").select("id").eq("is_published", true),
    db.from("deposit_captures").select("amount_cents, created_at").eq("status", "succeeded").gte("created_at", from.toISOString()),
  ]);
  const fleet = Math.max(1, vehicles?.length ?? 1);
  const rows = months.map((m) => {
    const end = addMonths(m, 1);
    const s = monthSummary(payments ?? [], reservations ?? [], m, end, fleet);
    const captured = (captures ?? []).filter((c) => new Date(c.created_at) >= m && new Date(c.created_at) < end).reduce((x, c) => x + c.amount_cents, 0);
    return { month: m, ...s, captured };
  });
  const year = rows.reduce((a, r) => ({ net: a.net + r.netCents + r.captured, days: a.days + r.bookedDays }), { net: 0, days: 0 });
  const exportHref = (type: string) => `/api/admin/export?type=${type}&from=${from.toISOString().slice(0, 10)}`;

  return (
    <AdminPage title={t("Paiements et rapports", "Payments & reports")} description={t("Montants confirmés par Stripe seulement. Les préautorisations actives ne sont pas des revenus. Taxes incluses dans les montants : consultez votre comptable pour les déclarations.", "Amounts confirmed by Stripe only. Active holds are not revenue. Amounts include taxes: see your accountant for filings.")}
      actions={<><a href={exportHref("payments")} className={buttonClass("secondary", "sm")}>{t("Exporter les paiements (CSV)", "Export payments (CSV)")}</a><a href={exportHref("reservations")} className={buttonClass("secondary", "sm")}>{t("Exporter les réservations (CSV)", "Export reservations (CSV)")}</a></>}>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat label={t("Net encaissé, 12 mois", "Net collected, 12 months")} value={formatMoney(year.net, locale)} hint={t("Paiements moins remboursements, plus prélèvements sur dépôts", "Payments less refunds, plus deposit captures")} />
        <Stat label={t("Jours loués, 12 mois", "Days rented, 12 months")} value={Math.round(year.days)} />
        <Stat label={t("Utilisation ce mois-ci", "Utilization this month")} value={`${Math.round(rows[0].utilization * 100)} %`} />
      </div>
      {(payments ?? []).length === 0 && <Notice className="mb-6">{t("Aucun paiement confirmé pour l'instant.", "No confirmed payments yet.")}</Notice>}
      <Panel title={t("Par mois", "By month")}>
        <DataTable head={[t("Mois", "Month"), t("Brut", "Gross"), t("Remboursé", "Refunded"), t("Net", "Net"), t("Prélevé sur dépôts", "Deposit captures"), t("Jours loués", "Days rented"), t("Utilisation", "Utilization"), t("Annulations", "Cancellations")]}>
          {rows.map((r) => (
            <tr key={r.month.toISOString()}>
              <td className="capitalize">{formatDateTime(r.month.toISOString(), locale, "LLLL yyyy")}</td>
              <td data-label={t("Brut", "Gross")} className="tabular-nums">{formatMoney(r.grossCents, locale, { decimals: true })}</td>
              <td data-label={t("Remboursé", "Refunded")} className="tabular-nums">{r.refundedCents ? formatMoney(r.refundedCents, locale, { decimals: true }) : "—"}</td>
              <td data-label={t("Net", "Net")} className="tabular-nums text-paper">{formatMoney(r.netCents, locale, { decimals: true })}</td>
              <td data-label={t("Prélevé sur dépôts", "Deposit captures")} className="tabular-nums">{r.captured ? formatMoney(r.captured, locale, { decimals: true }) : "—"}</td>
              <td data-label={t("Jours loués", "Days rented")} className="tabular-nums">{r.bookedDays}</td>
              <td data-label={t("Utilisation", "Utilization")} className="tabular-nums">{Math.round(r.utilization * 100)} %</td>
              <td data-label={t("Annulations", "Cancellations")} className="tabular-nums">{r.cancelled}</td>
            </tr>
          ))}
        </DataTable>
      </Panel>
    </AdminPage>
  );
}
