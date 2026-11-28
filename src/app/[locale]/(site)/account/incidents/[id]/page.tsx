import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { integrations } from "@/lib/env";
import { formatDateTime, formatMoney } from "@/lib/format";
import { incidentStatusLabels, incidentTone } from "@/lib/status-ui";
import { Badge, DefinitionList, Notice } from "@/components/ui/misc";
import { IncidentResponseForm, PayIncidentButton } from "@/components/site/incident-response";

export const metadata: Metadata = { robots: { index: false } };

export default async function CustomerIncident({ params, searchParams }: PageProps<"/[locale]/account/incidents/[id]">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const locale = l as Locale;
  await requireUser(locale, `/${locale}/account/incidents/${id}`);
  const t = tr(locale);
  const sp = await searchParams;
  const sb = (await createSupabaseServer())!;
  // RLS: only the renter's own incidents, and only after they were notified.
  const { data: inc } = await sb.from("incidents").select("id, reference, type, status, occurred_at, description, contract_clause, proposed_charge_cents, charge_calculation, charged_cents, renter_response, response_due_at, reservation_id, reservations(reference)").eq("id", id).maybeSingle();
  if (!inc) notFound();
  const r = (Array.isArray(inc.reservations) ? inc.reservations[0] : inc.reservations) as { reference: string } | null;
  const labels = incidentStatusLabels(locale);
  const due = (inc.proposed_charge_cents ?? 0) - inc.charged_cents;
  const types: Record<string, string> = locale === "fr" ? { damage: "Dommage", excess_mileage: "Kilométrage excédentaire", late_return: "Retour tardif", cleaning: "Nettoyage", lost_key: "Clé perdue", fuel: "Carburant", other: "Autre" } : { damage: "Damage", excess_mileage: "Excess mileage", late_return: "Late return", cleaning: "Cleaning", lost_key: "Lost key", fuel: "Fuel", other: "Other" };

  return (
    <section className="container-luxe max-w-3xl pt-32 pb-24">
      <Link href={`/${locale}/account/reservations/${inc.reservation_id}`} className="text-xs uppercase tracking-[0.16em] text-silver hover:text-paper">← {r?.reference}</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow mb-3">{t("Rapport d'incident", "Incident report")} · <span className="font-mono normal-case tracking-normal">{inc.reference}</span></p><h1 className="text-4xl font-light">{types[inc.type] ?? inc.type}</h1></div>
        <Badge tone={incidentTone(inc.status)}>{labels[inc.status] ?? inc.status}</Badge>
      </div>
      {sp.paid === "1" && inc.status !== "charge_successful" && <Notice className="mt-8">{t("Merci. Nous attendons la confirmation de Stripe.", "Thank you. We are waiting for Stripe's confirmation.")}</Notice>}
      <div className="mt-10 space-y-10">
        <DefinitionList items={[
          { term: t("Survenu", "Occurred"), value: inc.occurred_at ? formatDateTime(inc.occurred_at, locale, "PPP p") : "—" },
          { term: t("Clause du contrat", "Contract clause"), value: inc.contract_clause ?? "—" },
          { term: t("Frais proposés", "Proposed charge"), value: inc.proposed_charge_cents != null ? formatMoney(inc.proposed_charge_cents, locale, { decimals: true }) : t("Aucun", "None") },
          { term: t("Calcul", "Calculation"), value: inc.charge_calculation ?? "—" },
          ...(inc.charged_cents > 0 ? [{ term: t("Payé", "Paid"), value: formatMoney(inc.charged_cents, locale, { decimals: true }) }] : []),
        ]} />
        <div><h2 className="mb-3 text-xl font-light">{t("Description", "Description")}</h2><p className="whitespace-pre-wrap text-sm leading-relaxed text-silver">{inc.description}</p></div>
        <Notice>{t("Les photos et autres preuves sont disponibles sur demande. Aucun montant n'est prélevé avant que nous ayons examiné votre réponse.", "Photos and other evidence are available on request. Nothing is charged before we have considered your response.")}{inc.response_due_at && ` ${t("Merci de répondre avant le", "Please respond by")} ${formatDateTime(inc.response_due_at, locale, "PPP p")}.`}</Notice>
        {inc.renter_response && <div><h2 className="mb-3 text-xl font-light">{t("Vos réponses", "Your responses")}</h2><p className="whitespace-pre-wrap text-sm text-silver">{inc.renter_response}</p></div>}
        {!["resolved", "charge_successful", "charge_submitted"].includes(inc.status) && (
          <div><h2 className="mb-4 text-xl font-light">{inc.renter_response ? t("Ajouter une réponse", "Add a response") : t("Répondre", "Respond")}</h2><IncidentResponseForm incidentId={inc.id} locale={locale} hasCharge={inc.proposed_charge_cents != null && inc.proposed_charge_cents > 0} /></div>
        )}
        {integrations.stripe && ["approved_for_charge", "charge_failed"].includes(inc.status) && due > 0 && (
          <div><h2 className="mb-4 text-xl font-light">{t("Paiement", "Payment")}</h2><PayIncidentButton incidentId={inc.id} locale={locale} amount={formatMoney(due, locale, { decimals: true })} /></div>
        )}
      </div>
    </section>
  );
}
