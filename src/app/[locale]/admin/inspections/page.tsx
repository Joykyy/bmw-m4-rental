import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { nowMs } from "@/lib/clock";
import { AdminPage, DataTable } from "@/components/admin/ui";
import { Badge, EmptyState } from "@/components/ui/misc";

export default async function InspectionsAdmin({ params }: PageProps<"/[locale]/admin/inspections">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const since = new Date(nowMs() - 30 * 86400_000).toISOString();
  const { data } = await db
    .from("reservations")
    .select("id, reference, status, pickup_at, return_at, customers(full_name), vehicle_inspections(kind, completed_at)")
    .in("status", ["confirmed", "active", "completed", "disputed"])
    .gte("return_at", since)
    .order("pickup_at");
  const cell = (r: NonNullable<typeof data>[number], kind: "pickup" | "return") => {
    const ins = ((r.vehicle_inspections ?? []) as { kind: string; completed_at: string | null }[]).find((i) => i.kind === kind);
    const label = ins?.completed_at ? t("Terminée", "Done") : ins ? t("En cours", "In progress") : t("À faire", "To do");
    const tone = ins?.completed_at ? "ok" : ins ? "warn" : "neutral";
    return <Link href={`/${locale}/admin/inspections/${r.id}/${kind}`} className="inline-flex items-center gap-2 hover:underline"><Badge tone={tone}>{label}</Badge></Link>;
  };
  return (
    <AdminPage title={t("Inspections", "Inspections")} description={t("Départs et retours des 30 derniers jours et à venir. Chaque inspection exige le kilométrage, le carburant, chaque zone vérifiée et des photos.", "Pickups and returns from the last 30 days and upcoming. Each inspection requires odometer, fuel, every area checked, and photos.")}>
      <DataTable head={[t("Réservation", "Reservation"), t("Départ", "Pickup"), t("Inspection de départ", "Pickup inspection"), t("Retour", "Return"), t("Inspection de retour", "Return inspection")]} empty={!data?.length ? <EmptyState title={t("Rien à inspecter.", "Nothing to inspect.")} /> : undefined}>
        {(data ?? []).map((r) => {
          const c = (Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null } | null;
          return (
            <tr key={r.id} className="hover:bg-graphite/40">
              <td><Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link><span className="block text-xs text-silver">{c?.full_name}</span></td>
              <td data-label={t("Départ", "Pickup")} className="text-xs">{formatDateTime(r.pickup_at, locale, "PP p")}</td>
              <td data-label={t("Inspection de départ", "Pickup inspection")}>{cell(r, "pickup")}</td>
              <td data-label={t("Retour", "Return")} className="text-xs">{formatDateTime(r.return_at, locale, "PP p")}</td>
              <td data-label={t("Inspection de retour", "Return inspection")}>{["active", "completed", "disputed"].includes(r.status) ? cell(r, "return") : <span className="text-xs text-silver-2">—</span>}</td>
            </tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
