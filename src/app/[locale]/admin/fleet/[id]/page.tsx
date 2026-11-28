import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { adminGetVehicle } from "@/lib/data/admin-fleet";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { AdminPage, Panel } from "@/components/admin/ui";
import { VehicleForm } from "@/components/admin/vehicle-form";
import { VehicleMedia } from "@/components/admin/vehicle-media";
import { MaintenanceBlocks } from "@/components/admin/maintenance-blocks";

export default async function VehicleAdmin({ params }: PageProps<"/[locale]/admin/fleet/[id]">) {
  const { locale, id } = await params;
  if (!hasLocale(locale)) notFound();
  await requireStaff(locale);
  const t = tr(locale);
  if (id === "new") {
    return (
      <AdminPage title={t("Nouveau véhicule", "New vehicle")}>
        <VehicleForm vehicle={null} locale={locale} />
      </AdminPage>
    );
  }
  const vehicle = await adminGetVehicle(id);
  if (!vehicle) notFound();
  const db = createSupabaseAdmin()!;
  const { data: blocks } = await db.from("maintenance_blocks").select("id, starts_at, ends_at, kind, reason").eq("vehicle_id", id).gte("ends_at", new Date().toISOString()).order("starts_at");
  return (
    <AdminPage title={`${vehicle.make} ${vehicle.model} ${vehicle.trim}`.trim()}>
      <div className="space-y-6">
        <Panel title={t("Photos", "Photos")}>
          <VehicleMedia vehicleId={vehicle.id} images={vehicle.images} locale={locale} />
        </Panel>
        <Panel title={t("Entretien et indisponibilités", "Maintenance and unavailability")}>
          <MaintenanceBlocks
            vehicleId={vehicle.id}
            locale={locale}
            blocks={(blocks ?? []).map((b) => ({ id: b.id, kind: b.kind, reason: b.reason, startsLabel: formatDateTime(b.starts_at, locale, "PP p"), endsLabel: formatDateTime(b.ends_at, locale, "PP p") }))}
          />
        </Panel>
        <VehicleForm vehicle={vehicle} locale={locale} />
      </div>
    </AdminPage>
  );
}
