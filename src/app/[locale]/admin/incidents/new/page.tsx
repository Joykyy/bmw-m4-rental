import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { AdminPage, Panel } from "@/components/admin/ui";
import { NewIncidentForm } from "@/components/admin/incident-forms";

export default async function NewIncident({ params, searchParams }: PageProps<"/[locale]/admin/incidents/new">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const sp = await searchParams;
  const uuid = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/.test(v) ? v : undefined);
  const db = createSupabaseAdmin()!;
  const { data } = await db.from("reservations").select("id, reference, pickup_at, customers(full_name)").in("status", ["confirmed", "active", "completed", "disputed"]).order("pickup_at", { ascending: false }).limit(200);
  const reservations = (data ?? []).map((r) => ({ id: r.id, label: `${r.reference} · ${((Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null } | null)?.full_name ?? ""} · ${formatDateTime(r.pickup_at, locale, "PP")}` }));
  return (
    <AdminPage title={t("Nouvel incident", "New incident")} description={t("Décrivez les faits de façon neutre. Rien n'est communiqué au locataire ni facturé à cette étape.", "Describe the facts neutrally. Nothing is shared with the renter or charged at this step.")}>
      <Panel><NewIncidentForm locale={locale} reservations={reservations} defaultReservation={uuid(sp.reservation)} inspectionId={uuid(sp.inspection)} /></Panel>
    </AdminPage>
  );
}
