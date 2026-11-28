/* eslint-disable @next/next/no-img-element -- signed private URLs, not optimizable */
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { areaLabel, compareInspections, MIN_INSPECTION_PHOTOS, type Condition } from "@/lib/inspection";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Badge, Notice } from "@/components/ui/misc";
import { CompleteInspection, InspectionForm, InspectionPhotoUpload, StartInspectionButton } from "@/components/admin/inspection-form";
import { ButtonLink } from "@/components/ui/button";

export default async function InspectionPage({ params }: PageProps<"/[locale]/admin/inspections/[reservationId]/[kind]">) {
  const { locale: l, reservationId, kind } = await params;
  if (!hasLocale(l) || (kind !== "pickup" && kind !== "return") || !/^[0-9a-f-]{36}$/.test(reservationId)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const { data: r } = await db.from("reservations").select("id, reference, status, pickup_at, return_at, vehicles(make, model, mileage_km_per_day), customers(full_name), reservation_pricing(billable_days)").eq("id", reservationId).maybeSingle();
  if (!r) notFound();
  const { data: inspections } = await db.from("vehicle_inspections").select("*, inspection_items(area, condition, notes), inspection_photos(id, storage_path, caption, item_id, created_at)").eq("reservation_id", r.id);
  const ins = inspections?.find((i) => i.kind === kind);
  const pickup = inspections?.find((i) => i.kind === "pickup");
  const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T;
  const vehicle = one<{ make: string; model: string; mileage_km_per_day: number | null }>(r.vehicles);
  const customer = one<{ full_name: string | null }>(r.customers);
  const title = kind === "pickup" ? t("Inspection de départ", "Pickup inspection") : t("Inspection de retour", "Return inspection");

  let photos: { id: string; url: string | null; caption: string | null; area: string | null }[] = [];
  if (ins) {
    const list = (ins.inspection_photos ?? []) as { id: string; storage_path: string; caption: string | null; item_id: string | null }[];
    if (list.length) {
      const { data: signed } = await db.storage.from("inspection-photos").createSignedUrls(list.map((p) => p.storage_path), 600);
      const { data: itemRows } = await db.from("inspection_items").select("id, area").eq("inspection_id", ins.id);
      photos = list.map((p, i) => ({ id: p.id, url: signed?.[i]?.signedUrl ?? null, caption: p.caption, area: itemRows?.find((x) => x.id === p.item_id)?.area ?? null }));
    }
  }

  let comparison: ReturnType<typeof compareInspections> | null = null;
  const settings = await getAllSettings();
  if (kind === "return" && ins && pickup) {
    comparison = compareInspections(
      { odometer_km: pickup.odometer_km, fuel_eighths: pickup.fuel_eighths, items: pickup.inspection_items as { area: string; condition: Condition; notes: string | null }[] },
      { odometer_km: ins.odometer_km, fuel_eighths: ins.fuel_eighths, items: ins.inspection_items as { area: string; condition: Condition; notes: string | null }[] },
      { kmPerDay: vehicle?.mileage_km_per_day ?? null, billableDays: one<{ billable_days: number } | null>(r.reservation_pricing)?.billable_days ?? 0 },
    );
  }
  const previous = kind === "return" && pickup ? Object.fromEntries((pickup.inspection_items as { area: string; condition: Condition }[]).map((i) => [i.area, i.condition])) : undefined;

  return (
    <AdminPage
      title={title}
      description={<><Link href={`/${locale}/admin/reservations/${r.id}`} className="hover:text-paper">← {r.reference}</Link> · {customer?.full_name} · {vehicle?.make} {vehicle?.model} · {formatDateTime(kind === "pickup" ? r.pickup_at : r.return_at, locale, "PPP p")}</>}
      actions={ins?.completed_at ? <Badge tone="ok">{t("Terminée", "Completed")} · {formatDateTime(ins.completed_at, locale, "PP p")}</Badge> : ins ? <Badge tone="warn">{t("En cours", "In progress")}</Badge> : null}
    >
      {!ins ? (
        <Panel><StartInspectionButton reservationId={r.id} kind={kind} locale={locale} /></Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          <Panel title={t("Liste de vérification", "Checklist")}>
            <InspectionForm inspectionId={ins.id} locale={locale} locked={Boolean(ins.completed_at)} previous={previous}
              initial={{ odometer_km: ins.odometer_km, fuel_eighths: ins.fuel_eighths, notes: ins.notes, items: ins.inspection_items as { area: string; condition: Condition; notes: string | null }[] }} />
          </Panel>
          <div className="space-y-6">
            {comparison && (
              <Panel title={t("Comparaison avec le départ", "Comparison with pickup")}>
                <Notice className="mb-4">{t("Observations à examiner par le personnel. Une différence ne détermine pas la responsabilité : usure normale, dommage non noté au départ ou erreur d'inspection sont possibles.", "Observations for staff review. A difference does not determine liability: normal wear, damage missed at pickup or inspection error are all possible.")}</Notice>
                <ul className="space-y-2 text-sm">
                  <li>{t("Distance parcourue", "Distance driven")} : <span className="text-paper">{comparison.distanceKm ?? "—"} km</span>{comparison.allowanceKm != null && <span className="text-silver"> / {t("inclus", "included")} {comparison.allowanceKm} km</span>}</li>
                  {comparison.excessKm ? <li className="text-warn">{t("Excédent", "Excess")} : {comparison.excessKm} km{settings.fees.excessKmCents > 0 && ` · ${t("selon le tarif", "at the set rate")} ${formatMoney(comparison.excessKm * settings.fees.excessKmCents, locale, { decimals: true })}`}</li> : null}
                  <li>{t("Carburant", "Fuel")} : <span className={comparison.fuelDeltaEighths != null && comparison.fuelDeltaEighths < 0 ? "text-warn" : "text-paper"}>{comparison.fuelDeltaEighths == null ? "—" : `${comparison.fuelDeltaEighths > 0 ? "+" : ""}${comparison.fuelDeltaEighths}/8`}</span></li>
                  {comparison.changedAreas.length === 0 ? <li className="text-silver">{t("Aucune zone notée en moins bon état qu'au départ.", "No area recorded in worse condition than at pickup.")}</li> : comparison.changedAreas.map((c) => (
                    <li key={c.area} className="text-warn">{areaLabel(c.area, locale)} : {c.from} → {c.to}{c.notes ? ` · ${c.notes}` : ""}</li>
                  ))}
                </ul>
                {ins.completed_at && <ButtonLink href={`/${locale}/admin/incidents/new?reservation=${r.id}&inspection=${ins.id}`} size="sm" variant="secondary" className="mt-4">{t("Ouvrir un incident", "Open an incident")}</ButtonLink>}
              </Panel>
            )}
            <Panel title={`${t("Photos", "Photos")} (${photos.length}/${MIN_INSPECTION_PHOTOS})`}>
              {!ins.completed_at && <div className="mb-5"><InspectionPhotoUpload inspectionId={ins.id} locale={locale} /></div>}
              {photos.length === 0 ? <p className="text-sm text-silver-2">{t("Aucune photo.", "No photos.")}</p> : (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {photos.map((p) => (
                    <li key={p.id}>
                      {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer"><img src={p.url} alt={p.area ? areaLabel(p.area, locale) : t("Photo d'inspection", "Inspection photo")} className="aspect-[4/3] w-full rounded-sm object-cover" loading="lazy" /></a>}
                      {p.area && <p className="mt-1 text-[11px] text-silver">{areaLabel(p.area, locale)}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title={ins.completed_at ? t("Confirmation", "Confirmation") : t("Terminer", "Complete")}>
              {ins.completed_at ? (
                <div className="space-y-1 text-sm text-silver">
                  <p>{t("Inspecteur", "Inspector")} : <span className="text-paper">{ins.inspector_name}</span></p>
                  <p>{t("Locataire", "Renter")} : <span className="text-paper">{ins.renter_ack_name ? `${ins.renter_ack_name} · ${formatDateTime(ins.renter_acknowledged_at!, locale, "PP p")}` : t("absent (voir notes)", "absent (see notes)")}</span></p>
                </div>
              ) : <CompleteInspection inspectionId={ins.id} locale={locale} kind={kind} />}
            </Panel>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
