import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { nowMs } from "@/lib/clock";
import { TIMEZONE } from "@/lib/i18n/config";
import { TZDate } from "@date-fns/tz";
import { startOfMonth } from "date-fns";
import { reservationTone } from "@/lib/status-ui";
import type { ReservationStatus } from "@/lib/types";
import { AdminPage, Panel, Stat } from "@/components/admin/ui";
import { Badge, Notice } from "@/components/ui/misc";

export default async function AdminOverview({ params }: PageProps<"/[locale]/admin">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const d = await getDictionary(locale);
  const db = createSupabaseAdmin()!;
  const settings = await getAllSettings();
  const now = nowMs();
  const in7 = new Date(now + 7 * 86400_000).toISOString();
  const nowIso = new Date(now).toISOString();
  const monthStart = startOfMonth(new TZDate(now, TIMEZONE)).toISOString();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  const [toApprove, toVerify, docsToReview, awaitingPayment, activeCount, openIncidents, pickups, returns, payments, holds, paidInactive, webhookErrors, failedEmails] = await Promise.all([
    count(db.from("reservations").select("id", { count: "exact", head: true }).eq("status", "pending_approval")),
    count(db.from("reservations").select("id", { count: "exact", head: true }).eq("status", "pending_verification")),
    count(db.from("renter_documents").select("id", { count: "exact", head: true }).in("status", ["submitted", "under_review"])),
    count(db.from("reservations").select("id", { count: "exact", head: true }).eq("status", "pending_payment")),
    count(db.from("reservations").select("id", { count: "exact", head: true }).eq("status", "active")),
    count(db.from("incidents").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,charge_successful)")),
    db.from("reservations").select("id, reference, status, pickup_at, customers(full_name), deposit_authorizations(status), rental_agreements(status)").in("status", ["confirmed", "pending_payment"]).gte("pickup_at", nowIso).lte("pickup_at", in7).order("pickup_at"),
    db.from("reservations").select("id, reference, status, return_at, customers(full_name)").eq("status", "active").lte("return_at", in7).order("return_at"),
    db.from("payments").select("amount_cents, amount_refunded_cents").in("status", ["succeeded", "partially_refunded", "refunded"]).gte("paid_at", monthStart),
    db.from("deposit_authorizations").select("id, capture_before, amount_authorized_cents, reservations(id, reference, return_at)").eq("status", "authorized"),
    db.from("payments").select("id, amount_cents, reservations!inner(id, reference, status)").in("status", ["succeeded", "partially_refunded"]).in("reservations.status", ["cancelled", "rejected"]),
    db.from("stripe_events").select("id, type, error, received_at").not("error", "is", null).is("processed_at", null).limit(10),
    count(db.from("notifications").select("id", { count: "exact", head: true }).eq("status", "failed").gte("created_at", new Date(now - 7 * 86400_000).toISOString())),
  ]);
  const gross = (payments.data ?? []).reduce((s, p) => s + p.amount_cents, 0);
  const refunded = (payments.data ?? []).reduce((s, p) => s + p.amount_refunded_cents, 0);
  const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T;
  const buffer = settings.booking.inspectionBufferHours * 3600_000;
  const riskyHolds = (holds.data ?? []).filter((h) => { const r = one<{ return_at: string } | null>(h.reservations); return h.capture_before && r && new Date(h.capture_before).getTime() < new Date(r.return_at).getTime() + buffer; });
  const paidInactiveRows = (paidInactive.data ?? []) as unknown as { id: string; amount_cents: number; reservations: { id: string; reference: string; status: string } }[];

  return (
    <AdminPage title={t("Vue d'ensemble", "Overview")} description={formatDateTime(new Date(now).toISOString(), locale, "PPPP")}>
      {(paidInactiveRows.length > 0 || (webhookErrors.data ?? []).length > 0 || riskyHolds.length > 0 || failedEmails > 0) && (
        <div className="mb-8 space-y-3">
          {paidInactiveRows.map((p) => <Notice key={p.id} tone="danger">{t("Paiement reçu pour une réservation annulée ou refusée : ", "Payment received for a cancelled or rejected reservation: ")}<Link className="underline" href={`/${locale}/admin/reservations/${one<{ id: string }>(p.reservations).id}`}>{one<{ reference: string }>(p.reservations).reference}</Link> ({formatMoney(p.amount_cents, locale, { decimals: true })}). {t("Remboursez si nécessaire.", "Refund if needed.")}</Notice>)}
          {(webhookErrors.data ?? []).length > 0 && <Notice tone="danger">{t(`${webhookErrors.data!.length} événement(s) Stripe en erreur (Stripe réessaie automatiquement). Dernier : `, `${webhookErrors.data!.length} Stripe event(s) failed (Stripe retries automatically). Latest: `)}{webhookErrors.data![0].type} · {webhookErrors.data![0].error}</Notice>}
          {riskyHolds.length > 0 && <Notice tone="warn">{t(`${riskyHolds.length} préautorisation(s) expirent avant la fin de l'inspection de retour.`, `${riskyHolds.length} hold(s) expire before the return inspection ends.`)} <Link className="underline" href={`/${locale}/admin/deposits`}>{t("Dépôts", "Deposits")}</Link></Notice>}
          {failedEmails > 0 && <Notice tone="warn">{t(`${failedEmails} courriel(s) en échec cette semaine.`, `${failedEmails} email(s) failed this week.`)}</Notice>}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href={`/${locale}/admin/reservations?status=pending_approval`}><Stat label={t("À approuver", "To approve")} value={toApprove} tone={toApprove ? "warn" : undefined} hint={t(`${toVerify} en attente de documents`, `${toVerify} awaiting documents`)} /></Link>
        <Link href={`/${locale}/admin/renters`}><Stat label={t("Documents à examiner", "Documents to review")} value={docsToReview} tone={docsToReview ? "warn" : undefined} /></Link>
        <Link href={`/${locale}/admin/reservations?status=pending_payment`}><Stat label={t("En attente de paiement", "Awaiting payment")} value={awaitingPayment} /></Link>
        <Stat label={t("Locations en cours", "Active rentals")} value={activeCount} />
        <Stat label={t("Encaissé ce mois-ci (Stripe)", "Collected this month (Stripe)")} value={formatMoney(gross - refunded, locale)} hint={refunded > 0 ? t(`${formatMoney(gross, locale)} brut, ${formatMoney(refunded, locale)} remboursé`, `${formatMoney(gross, locale)} gross, ${formatMoney(refunded, locale)} refunded`) : t("Paiements confirmés par Stripe", "Payments confirmed by Stripe")} />
        <Link href={`/${locale}/admin/deposits`}><Stat label={t("Préautorisations actives", "Active holds")} value={(holds.data ?? []).length} hint={t("Ne sont pas des revenus", "Not revenue")} /></Link>
        <Link href={`/${locale}/admin/incidents`}><Stat label={t("Incidents ouverts", "Open incidents")} value={openIncidents} tone={openIncidents ? "warn" : undefined} /></Link>
        <Stat label={t("Réservations en ligne", "Online bookings")} value={settings.booking.bookingsEnabled ? t("Ouvertes", "Open") : t("Fermées", "Closed")} tone={settings.booking.bookingsEnabled ? "ok" : "warn"} />
      </div>
      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Panel title={t("Départs des 7 prochains jours", "Pickups in the next 7 days")}>
          {!pickups.data?.length ? <p className="text-sm text-silver-2">{t("Aucun départ prévu.", "No pickups scheduled.")}</p> : (
            <ul className="divide-y divide-line text-sm">
              {pickups.data.map((r) => {
                const deposit = ((r.deposit_authorizations ?? []) as { status: string }[]).some((x) => x.status === "authorized");
                const signed = ((r.rental_agreements ?? []) as { status: string }[]).some((x) => x.status === "signed");
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link>
                    <span className="text-silver">{one<{ full_name: string | null } | null>(r.customers)?.full_name}</span>
                    <span className="text-xs text-silver">{formatDateTime(r.pickup_at, locale, "EEE d MMM p")}</span>
                    <span className="flex gap-1.5">
                      <Badge tone={reservationTone[r.status as ReservationStatus]}>{d.account.statuses[r.status as ReservationStatus]}</Badge>
                      <Badge tone={signed ? "ok" : "warn"}>{t("Contrat", "Agreement")}</Badge>
                      <Badge tone={deposit ? "ok" : "warn"}>{t("Dépôt", "Deposit")}</Badge>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title={t("Retours des 7 prochains jours", "Returns in the next 7 days")}>
          {!returns.data?.length ? <p className="text-sm text-silver-2">{t("Aucun retour prévu.", "No returns scheduled.")}</p> : (
            <ul className="divide-y divide-line text-sm">
              {returns.data.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link>
                  <span className="text-silver">{one<{ full_name: string | null } | null>(r.customers)?.full_name}</span>
                  <span className={new Date(r.return_at).getTime() < now ? "text-xs text-danger" : "text-xs text-silver"}>{formatDateTime(r.return_at, locale, "EEE d MMM p")}</span>
                  <Link href={`/${locale}/admin/inspections/${r.id}/return`} className="text-xs text-gold hover:underline">{t("Inspection", "Inspection")} →</Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AdminPage>
  );
}
