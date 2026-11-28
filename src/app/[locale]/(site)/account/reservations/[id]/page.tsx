import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDateTime, formatMoney } from "@/lib/format";
import { reservationTone } from "@/lib/status-ui";
import { docChecklist, requiredDocTypes } from "@/lib/verification";
import type { PricingBreakdown } from "@/lib/pricing";
import type { ReservationStatus } from "@/lib/types";
import { Badge, DefinitionList, Notice } from "@/components/ui/misc";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { ChangeRequest } from "@/components/site/change-request";
import { CustomerReservationSteps } from "@/components/site/customer-reservation-steps";
import { ButtonLink } from "@/components/ui/button";
import { Markdown } from "@/lib/markdown";
import { integrations } from "@/lib/env";
import { nowMs } from "@/lib/clock";
import { AuthorizeDepositButton, PayRentalButton } from "@/components/site/checkout-buttons";

export const metadata: Metadata = { robots: { index: false } };

export default async function CustomerReservation({ params, searchParams }: PageProps<"/[locale]/account/reservations/[id]">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireUser(locale, `/${locale}/account/reservations/${id}`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sp = await searchParams;
  const sb = (await createSupabaseServer())!;
  // RLS: returns nothing unless this reservation belongs to the signed-in customer.
  const { data: r } = await sb.from("reservations").select("id, reference, status, pickup_at, return_at, customer_id, cancellation_requested_at, modification_request, reservation_pricing(*)").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [d, settings, { data: docs }, { data: payments }, { data: deposits }, { data: agreements }, { data: incidents }] = await Promise.all([
    getDictionary(locale),
    getAllSettings(),
    sb.from("renter_documents").select("doc_type, status, expires_on").eq("customer_id", r.customer_id),
    sb.from("payments").select("id, kind, amount_cents, amount_refunded_cents, status, receipt_url, paid_at, created_at").eq("reservation_id", id).order("created_at"),
    sb.from("deposit_authorizations").select("status, amount_requested_cents, amount_authorized_cents, amount_captured_cents, capture_before, authorized_at, released_at").eq("reservation_id", id).order("created_at", { ascending: false }),
    sb.from("rental_agreements").select("id, status, created_at").eq("reservation_id", id).neq("status", "void"),
    sb.from("incidents").select("id, reference, type, status, description, proposed_charge_cents, renter_response").eq("reservation_id", id),
  ]);
  const st = r.status as ReservationStatus;
  const x = d.reservation;
  const pricing = (Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing) as { breakdown: PricingBreakdown; deposit_cents: number } | null;
  const checklist = docChecklist(requiredDocTypes(settings), docs ?? [], new Date(r.return_at));
  const deposit = deposits?.[0];
  const agreement = agreements?.[0];
  const rentalPaid = (payments ?? []).some((p) => p.kind === "rental" && p.status === "succeeded");
  const confirmed = ["confirmed", "active", "completed"].includes(st);
  const depositOpensAt = new Date(r.pickup_at).getTime() - settings.booking.depositHoldWindowHours * 3600_000;

  // Pickup/return instructions are staff-only settings, shown only to confirmed renters.
  let instructions: { pickup: string; ret: string } | null = null;
  if (confirmed) {
    const admin = createSupabaseAdmin();
    const { data: priv } = admin ? await admin.from("settings").select("value").eq("key", "private").maybeSingle() : { data: null };
    const v = (priv?.value ?? {}) as { pickupInstructions?: { fr: string; en: string }; returnInstructions?: { fr: string; en: string } };
    instructions = { pickup: pick(locale, v.pickupInstructions?.fr, v.pickupInstructions?.en), ret: pick(locale, v.returnInstructions?.fr, v.returnInstructions?.en) };
  }
  const docLabels: Record<string, string> = locale === "fr"
    ? { drivers_licence_front: "Permis (recto)", drivers_licence_back: "Permis (verso)", proof_of_insurance: "Preuve d'assurance", faq27_endorsement: "Avenant F.A.Q. no 27" }
    : { drivers_licence_front: "Licence (front)", drivers_licence_back: "Licence (back)", proof_of_insurance: "Proof of insurance", faq27_endorsement: "Q.E.F. No. 27 endorsement" };
  const docStatus: Record<string, string> = locale === "fr"
    ? { not_submitted: "Non soumis", submitted: "Soumis", under_review: "En examen", approved: "Approuvé", rejected: "Refusé", expired: "Expiré" }
    : { not_submitted: "Not submitted", submitted: "Submitted", under_review: "Under review", approved: "Approved", rejected: "Rejected", expired: "Expired" };

  return (
    <section className="container-luxe pt-32 pb-24">
      <Link href={`/${locale}/account`} className="text-xs uppercase tracking-[0.16em] text-silver hover:text-paper">← {x.back}</Link>
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-3">{x.title} · <span className="font-mono normal-case tracking-normal">{r.reference}</span></p>
          <h1 className="text-4xl font-light">{formatDateTime(r.pickup_at, locale, "d MMM")} → {formatDateTime(r.return_at, locale, "d MMM yyyy")}</h1>
        </div>
        <Badge tone={reservationTone[st]}>{d.account.statuses[st]}</Badge>
      </div>

      {sp.paid === "1" && !rentalPaid && <Notice tone="neutral" className="mt-8">{locale === "fr" ? "Merci. Nous attendons la confirmation de Stripe; cette page se mettra à jour dès sa réception." : "Thank you. We are waiting for Stripe's confirmation; this page updates once it arrives."}</Notice>}
      {sp.deposit === "1" && deposit?.status !== "authorized" && <Notice tone="neutral" className="mt-8">{locale === "fr" ? "Merci. Nous attendons la confirmation de la préautorisation par Stripe." : "Thank you. We are waiting for Stripe to confirm the authorization hold."}</Notice>}
      {x.next[st] && <Notice tone={st === "pending_payment" || st === "pending_verification" ? "warn" : "neutral"} className="mt-8"><strong className="font-medium">{x.nextStep}:</strong> {x.next[st]}</Notice>}

      <div className="mt-10 grid gap-12 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-12">
          <CustomerReservationSteps
            reservationId={r.id}
            status={st}
            locale={locale}
            rentalPaid={rentalPaid}
            agreement={agreement ?? null}
            deposit={deposit ?? null}
            actions={integrations.stripe && pricing ? {
              pay: st === "pending_payment" ? <PayRentalButton reservationId={r.id} locale={locale} amount={formatMoney(pricing.breakdown.rentalTotalCents, locale, { decimals: true })} /> : undefined,
              deposit: st === "confirmed" && pricing.deposit_cents > 0 && (!deposit || ["authorization_failed", "pending_authorization", "expired"].includes(deposit.status)) ? (
                <AuthorizeDepositButton reservationId={r.id} locale={locale} amount={formatMoney(pricing.deposit_cents, locale)} opensAt={depositOpensAt > nowMs() ? formatDateTime(new Date(depositOpensAt).toISOString(), locale, "PPPP p") : null} />
              ) : undefined,
            } : undefined}
          />

          <div>
            <h2 className="mb-5 text-xl font-light">{x.dates}</h2>
            <DefinitionList items={[{ term: x.pickup, value: formatDateTime(r.pickup_at, locale, "PPPP p") }, { term: x.return, value: formatDateTime(r.return_at, locale, "PPPP p") }]} />
          </div>

          <div>
            <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-light">{x.documents}</h2><Link href={`/${locale}/account/documents?reservation=${r.id}`} className="text-sm text-paper underline decoration-gold/50 underline-offset-4">{x.manageDocuments}</Link></div>
            <DefinitionList items={checklist.map((c) => ({ term: docLabels[c.type] ?? c.type, value: <Badge tone={c.status === "approved" ? "ok" : c.status === "rejected" || c.status === "expired" ? "danger" : c.status === "not_submitted" ? "warn" : "neutral"}>{docStatus[c.status]}</Badge> }))} />
          </div>

          <div>
            <h2 className="mb-5 text-xl font-light">{x.receipts}</h2>
            {!payments?.length ? <p className="text-sm text-silver-2">{x.noPayments}</p> : (
              <ul className="divide-y divide-line border-y border-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <span className="text-paper">{formatMoney(p.amount_cents, locale, { decimals: true })}{p.amount_refunded_cents > 0 && <span className="text-silver"> · {formatMoney(p.amount_refunded_cents, locale, { decimals: true })} {x.refunded}</span>}</span>
                    <span className="text-silver">{p.paid_at ? formatDateTime(p.paid_at, locale, "PP") : ""}</span>
                    <Badge tone={p.status === "succeeded" ? "ok" : p.status === "failed" ? "danger" : "neutral"}>{p.status}</Badge>
                    {p.receipt_url && <a href={p.receipt_url} target="_blank" rel="noopener noreferrer" className="text-paper underline underline-offset-4">{x.receipt}</a>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(incidents ?? []).length > 0 && (
            <div>
              <h2 className="mb-5 text-xl font-light">{x.incidents}</h2>
              <ul className="space-y-4">
                {incidents!.map((i) => (
                  <li key={i.id} className="rounded-sm border border-line p-4 text-sm">
                    <p className="text-paper">{i.reference} · {i.type} · {i.status}</p>
                    <p className="mt-2 whitespace-pre-wrap text-silver">{i.description}</p>
                    {i.proposed_charge_cents != null && <p className="mt-2 text-paper">{formatMoney(i.proposed_charge_cents, locale, { decimals: true })}</p>}
                    <ButtonLink href={`/${locale}/account/incidents/${i.id}`} variant="secondary" size="sm" className="mt-3">{x.respond}</ButtonLink>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h2 className="mb-5 text-xl font-light">{x.instructions}</h2>
            {instructions && (instructions.pickup || instructions.ret) ? (
              <div className="space-y-6">
                {instructions.pickup && <div><h3 className="eyebrow mb-2">{x.pickupInstructions}</h3><Markdown source={instructions.pickup} /></div>}
                {instructions.ret && <div><h3 className="eyebrow mb-2">{x.returnInstructions}</h3><Markdown source={instructions.ret} /></div>}
              </div>
            ) : <p className="text-sm text-silver-2">{x.instructionsLater}</p>}
          </div>

          {!["completed", "cancelled", "rejected"].includes(st) && (
            <div>
              <h2 className="mb-5 text-xl font-light">{x.requestChange}</h2>
              {r.cancellation_requested_at || r.modification_request ? <Notice>{x.changePending}</Notice> : (
                <ChangeRequest id={r.id} canWithdraw={["requested", "pending_verification", "pending_approval"].includes(st)} labels={{ ...x, error: d.common.error, confirmWithdraw: locale === "fr" ? "Retirer cette demande?" : "Withdraw this request?" }} />
              )}
            </div>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
          {pricing && <div className="rounded-sm border border-line bg-graphite/60 p-6"><PriceBreakdown pricing={pricing.breakdown} locale={locale} labels={d.booking} /></div>}
          <div className="rounded-sm border border-line p-6 text-sm">
            <p className="eyebrow mb-3">{x.depositStatus}</p>
            <p className="text-paper">{x.depositStatuses[(deposit?.status ?? "none") as keyof typeof x.depositStatuses]}</p>
            {deposit?.amount_authorized_cents ? <p className="mt-1 text-silver">{formatMoney(deposit.amount_authorized_cents, locale)}{deposit.amount_captured_cents > 0 && ` · ${locale === "fr" ? "prélevé" : "captured"} ${formatMoney(deposit.amount_captured_cents, locale, { decimals: true })}`}</p> : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
