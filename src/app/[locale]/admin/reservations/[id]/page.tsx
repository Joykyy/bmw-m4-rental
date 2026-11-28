import Link from "next/link";
import { notFound } from "next/navigation";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { hasLocale, TIMEZONE, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { loadReservationDetail } from "@/lib/data/admin-reservation";
import { reservationReadiness } from "@/lib/actions/admin/reservations";
import { formatDateTime, formatMoney } from "@/lib/format";
import { reservationTone } from "@/lib/status-ui";
import type { PricingBreakdown } from "@/lib/pricing";
import type { ReservationStatus } from "@/lib/types";
import { AdminPage, Panel } from "@/components/admin/ui";
import { ReservationActions } from "@/components/admin/reservation-actions";
import { NotesBox } from "@/components/admin/notes";
import { PaymentsPanel, DepositPanel, AgreementPanel } from "@/components/admin/reservation-money";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { Badge, DefinitionList, Notice } from "@/components/ui/misc";
import { Check, X } from "lucide-react";

const local = (iso: string) => {
  const z = new TZDate(new Date(iso), TIMEZONE);
  return { date: format(z, "yyyy-MM-dd"), time: format(z, "HH:mm") };
};

export default async function ReservationAdmin({ params }: PageProps<"/[locale]/admin/reservations/[id]">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const [d, detail] = await Promise.all([getDictionary(locale), loadReservationDetail(id)]);
  if (!detail) notFound();
  const { r, customer, vehicle, pricing } = detail;
  const ready = await reservationReadiness(id);
  const st = r.status as ReservationStatus;
  const p = local(r.pickup_at);
  const rt = local(r.return_at);
  const check = (ok: boolean | undefined, label: string) => (
    <li className="flex items-center gap-2 text-sm">{ok ? <Check className="size-4 text-ok" /> : <X className="size-4 text-silver-2" />}<span className={ok ? "text-paper" : "text-silver"}>{label}</span></li>
  );
  const drivers = (r.additional_drivers ?? []) as { name: string; licenceNumber: string }[];

  return (
    <AdminPage
      title={`${t("Réservation", "Reservation")} ${r.reference}`}
      description={<span className="flex flex-wrap items-center gap-3"><Badge tone={reservationTone[st]}>{d.account.statuses[st]}</Badge>{vehicle && <span>{vehicle.make} {vehicle.model} {vehicle.trim}</span>}</span>}
    >
      {(r.cancellation_requested_at || r.modification_request) && (
        <Notice tone="warn" className="mb-6">
          {r.cancellation_requested_at && <p>{t("Le locataire demande l'annulation", "Renter requested cancellation")} ({formatDateTime(r.cancellation_requested_at, locale, "PP p")}){r.cancellation_reason ? ` : ${r.cancellation_reason}` : ""}</p>}
          {r.modification_request && <p>{t("Demande de modification", "Modification request")} : {r.modification_request}</p>}
        </Notice>
      )}
      <div className="mb-6">
        <ReservationActions id={r.id} status={st} locale={locale} documentsApproved={!!ready?.documentsApproved} hasChangeRequest={!!(r.cancellation_requested_at || r.modification_request)} local={{ pickupDate: p.date, pickupTime: p.time, returnDate: rt.date, returnTime: rt.time }} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title={t("Détails", "Details")}>
            <DefinitionList items={[
              { term: t("Départ", "Pickup"), value: formatDateTime(r.pickup_at, locale, "PPPP p") },
              { term: t("Retour", "Return"), value: formatDateTime(r.return_at, locale, "PPPP p") },
              { term: t("Bloqué jusqu'à", "Blocked until"), value: formatDateTime(r.blocked_until, locale, "PPP p") },
              ...(r.hold_expires_at && ["requested", "pending_verification", "pending_approval", "pending_payment"].includes(st) ? [{ term: t("Retenue expire", "Hold expires"), value: formatDateTime(r.hold_expires_at, locale, "PPP p") }] : []),
              { term: t("Langue", "Language"), value: r.locale.toUpperCase() },
              ...(drivers.length ? [{ term: t("Conducteurs additionnels", "Additional drivers"), value: drivers.map((x) => x.name).join(", ") }] : []),
              ...(r.customer_notes ? [{ term: t("Note du client", "Customer note"), value: <span className="whitespace-pre-wrap">{r.customer_notes}</span> }] : []),
              ...(r.rejection_reason ? [{ term: t("Motif du refus", "Rejection reason"), value: r.rejection_reason }] : []),
              ...(r.cancellation_reason && st === "cancelled" ? [{ term: t("Motif d'annulation", "Cancellation reason"), value: r.cancellation_reason }] : []),
            ]} />
          </Panel>
          <PaymentsPanel detail={detail} locale={locale} />
          <DepositPanel detail={detail} locale={locale} />
          <AgreementPanel detail={detail} locale={locale} />
          <Panel title={t("Inspections et incidents", "Inspections and incidents")}>
            <ul className="space-y-2 text-sm">
              {(["pickup", "return"] as const).map((k) => {
                const ins = detail.inspections.find((i) => i.kind === k);
                return (
                  <li key={k} className="flex items-center justify-between gap-4">
                    <span>{k === "pickup" ? t("Inspection de départ", "Pickup inspection") : t("Inspection de retour", "Return inspection")}</span>
                    <Link href={`/${locale}/admin/inspections/${r.id}/${k}`} className="text-paper underline-offset-4 hover:underline">{ins?.completed_at ? t("Complétée", "Completed") : ins ? t("En cours", "In progress") : t("Commencer", "Start")} →</Link>
                  </li>
                );
              })}
              {detail.incidents.map((inc) => (
                <li key={inc.id} className="flex items-center justify-between gap-4">
                  <span>{inc.reference} · {inc.type}</span>
                  <Link href={`/${locale}/admin/incidents/${inc.id}`} className="text-paper underline-offset-4 hover:underline">{inc.status} →</Link>
                </li>
              ))}
              <li><Link href={`/${locale}/admin/incidents/new?reservation=${r.id}`} className="text-gold underline-offset-4 hover:underline">{t("Créer un incident", "Create incident")}</Link></li>
            </ul>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={t("Locataire", "Renter")} actions={customer && <Link href={`/${locale}/admin/renters/${customer.id}`} className="text-xs text-silver hover:text-paper">{t("Dossier", "Profile")} →</Link>}>
            {customer && (
              <div className="space-y-1 text-sm">
                <p className="text-paper">{customer.full_name}</p>
                <p className="text-silver">{customer.email}</p>
                <p className="text-silver">{customer.phone}</p>
                <p className="pt-2 text-xs text-silver-2">{t("Vérification", "Verification")}: <span className="text-paper">{d.account.verificationStatuses[customer.verification_status as keyof typeof d.account.verificationStatuses]}</span></p>
              </div>
            )}
          </Panel>
          <Panel title={t("Préparation", "Readiness")}>
            <ul className="space-y-2">
              {check(ready?.documentsApproved, t("Documents requis approuvés", "Required documents approved"))}
              {check(ready?.rentalPaid, t("Location payée (confirmé par Stripe)", "Rental paid (Stripe confirmed)"))}
              {check(ready?.agreementSigned, t("Contrat signé", "Agreement signed"))}
              {check(ready?.depositAuthorized, t("Dépôt autorisé (confirmé par Stripe)", "Deposit authorized (Stripe confirmed)"))}
              {check(ready?.depositCoversReturn, t("La préautorisation couvre le retour et l'inspection", "Hold covers return and inspection"))}
              {check(ready?.pickupInspectionDone, t("Inspection de départ", "Pickup inspection"))}
              {check(ready?.returnInspectionDone, t("Inspection de retour", "Return inspection"))}
            </ul>
          </Panel>
          {pricing && (
            <Panel title={t("Prix (instantané à la demande)", "Price (snapshot at request)")}>
              <PriceBreakdown pricing={pricing.breakdown as PricingBreakdown} locale={locale} labels={d.booking} />
            </Panel>
          )}
          <Panel title={t("Notes internes", "Internal notes")}>
            <NotesBox entityType="reservation" entityId={r.id} locale={locale} notes={detail.notes.map((n) => ({ id: n.id, body: n.body, meta: `${formatDateTime(n.created_at, locale, "PP p")}${(n.profiles as { full_name?: string } | null)?.full_name ? ` · ${(n.profiles as { full_name?: string }).full_name}` : ""}` }))} />
          </Panel>
          <Panel title={t("Historique", "History")}>
            <ul className="space-y-2 text-xs">
              {detail.audit.map((a, i) => (
                <li key={i} className="flex justify-between gap-3"><span className="text-paper">{a.action}</span><span className="text-silver-2">{formatDateTime(a.created_at, locale, "PP p")}{a.actor_email ? ` · ${a.actor_email}` : ""}</span></li>
              ))}
              {detail.notifications.map((n, i) => (
                <li key={`n${i}`} className="flex justify-between gap-3"><span className="text-silver">✉ {n.template} · {n.status}</span><span className="text-silver-2">{formatDateTime(n.created_at, locale, "PP p")}</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      <p className="mt-8 text-xs text-silver-2">{t("Total", "Total")}: {pricing ? formatMoney(pricing.rental_total_cents, locale, { decimals: true }) : "—"}</p>
    </AdminPage>
  );
}
