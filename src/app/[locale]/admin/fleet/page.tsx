import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { adminListVehicles } from "@/lib/data/admin-fleet";
import { formatMoney } from "@/lib/format";
import { AdminPage, DataTable } from "@/components/admin/ui";
import { Badge, EmptyState } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

export default async function FleetAdmin({ params }: PageProps<"/[locale]/admin/fleet">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  await requireStaff(locale);
  const t = tr(locale);
  const vehicles = await adminListVehicles();
  return (
    <AdminPage title={t("Flotte", "Fleet")} description={t("Gérez les véhicules, photos, tarifs et périodes d'indisponibilité.", "Manage vehicles, photos, rates and unavailable periods.")} actions={<ButtonLink href={`/${locale}/admin/fleet/new`} size="sm">{t("Ajouter un véhicule", "Add vehicle")}</ButtonLink>}>
      <DataTable head={[t("Véhicule", "Vehicle"), t("Tarif / jour", "Daily rate"), t("Dépôt", "Deposit"), t("Statut", "Status"), t("Publié", "Published")]} empty={vehicles.length === 0 ? <EmptyState title={t("Aucun véhicule.", "No vehicles.")} /> : undefined}>
        {vehicles.map((v) => (
          <tr key={v.id}>
            <td><Link href={`/${locale}/admin/fleet/${v.id}`} className="text-paper underline-offset-4 hover:underline">{v.make} {v.model} {v.trim}</Link></td>
            <td data-label={t("Tarif", "Rate")} className="tabular-nums">{formatMoney(v.dailyRateCents, locale)}</td>
            <td data-label={t("Dépôt", "Deposit")} className="tabular-nums">{formatMoney(v.depositCents, locale)}</td>
            <td data-label={t("Statut", "Status")}><Badge tone={v.status === "available" ? "ok" : v.status === "maintenance" ? "warn" : "neutral"}>{v.status}</Badge></td>
            <td data-label={t("Publié", "Published")}>{v.isPublished ? t("Oui", "Yes") : t("Non", "No")}</td>
          </tr>
        ))}
      </DataTable>
    </AdminPage>
  );
}
