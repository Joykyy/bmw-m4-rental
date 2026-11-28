import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { reservationTone } from "@/lib/status-ui";
import type { ReservationStatus } from "@/lib/types";
import { AdminPage, DataTable } from "@/components/admin/ui";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

const STATUSES: ReservationStatus[] = ["requested", "pending_verification", "pending_approval", "pending_payment", "confirmed", "active", "completed", "cancelled", "rejected", "disputed"];

export default async function ReservationsAdmin({ params, searchParams }: PageProps<"/[locale]/admin/reservations">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const d = await getDictionary(locale);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const status = typeof sp.status === "string" && STATUSES.includes(sp.status as ReservationStatus) ? sp.status : "";
  const when = typeof sp.when === "string" ? sp.when : "";

  const db = createSupabaseAdmin()!;
  let query = db
    .from("reservations")
    .select("id, reference, status, pickup_at, return_at, cancellation_requested_at, modification_request, customers!inner(full_name, email), reservation_pricing(rental_total_cents)")
    .order("pickup_at", { ascending: when !== "past" })
    .limit(q ? 1000 : 200);
  if (status) query = query.eq("status", status);
  if (when === "upcoming") query = query.gte("pickup_at", new Date().toISOString());
  if (when === "past") query = query.lt("return_at", new Date().toISOString());
  const { data } = await query;
  // Search across reference, renter name and email (small single-fleet data set; filtered server-side).
  const needle = q.toLowerCase();
  const rows = (data ?? []).filter((r) => {
    if (!needle) return true;
    const c = (Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null; email: string } | null;
    return r.reference.toLowerCase().includes(needle) || (c?.email ?? "").toLowerCase().includes(needle) || (c?.full_name ?? "").toLowerCase().includes(needle);
  });

  return (
    <AdminPage title={t("Réservations", "Reservations")}>
      <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_14rem_12rem_auto]" role="search">
        <Input name="q" defaultValue={q} placeholder={t("Référence, nom ou courriel", "Reference, name or email")} aria-label={t("Rechercher", "Search")} />
        <Select name="status" defaultValue={status} aria-label={t("Statut", "Status")}>
          <option value="">{t("Tous les statuts", "All statuses")}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{d.account.statuses[s]}</option>)}
        </Select>
        <Select name="when" defaultValue={when} aria-label={t("Période", "Period")}>
          <option value="">{t("Toutes les dates", "All dates")}</option>
          <option value="upcoming">{t("À venir", "Upcoming")}</option>
          <option value="past">{t("Passées", "Past")}</option>
        </Select>
        <Button type="submit" variant="secondary">{t("Filtrer", "Filter")}</Button>
      </form>
      <DataTable head={[t("Référence", "Reference"), t("Locataire", "Renter"), t("Dates", "Dates"), t("Total", "Total"), t("Statut", "Status")]} empty={!rows?.length ? <EmptyState title={t("Aucune réservation.", "No reservations.")} /> : undefined}>
        {(rows ?? []).map((r) => {
          const c = (Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null; email: string };
          const p = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { rental_total_cents: number } | null;
          const st = r.status as ReservationStatus;
          return (
            <tr key={r.id} className="hover:bg-graphite/40">
              <td><Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper underline-offset-4 hover:underline">{r.reference}</Link></td>
              <td data-label={t("Locataire", "Renter")}>{c?.full_name ?? "—"}<span className="block text-xs text-silver">{c?.email}</span></td>
              <td data-label={t("Dates", "Dates")} className="text-xs">{formatDateTime(r.pickup_at, locale, "PP p")}<br />→ {formatDateTime(r.return_at, locale, "PP p")}</td>
              <td data-label={t("Total", "Total")} className="tabular-nums">{p ? formatMoney(p.rental_total_cents, locale, { decimals: true }) : "—"}</td>
              <td data-label={t("Statut", "Status")}>
                <Badge tone={reservationTone[st]}>{d.account.statuses[st]}</Badge>
                {(r.cancellation_requested_at || r.modification_request) && <Badge tone="warn" className="ml-2">{t("Demande client", "Customer request")}</Badge>}
              </td>
            </tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
