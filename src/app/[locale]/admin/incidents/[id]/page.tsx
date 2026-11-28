/* eslint-disable @next/next/no-img-element -- signed private URLs */
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { centsToInput } from "@/lib/money";
import { nowMs } from "@/lib/clock";
import { incidentStatusLabels, incidentTone } from "@/lib/status-ui";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Badge, DefinitionList, Notice } from "@/components/ui/misc";
import { EvidenceUpload, IncidentEditor, IncidentWorkflow, incidentTypeLabels } from "@/components/admin/incident-forms";
import { NotesBox } from "@/components/admin/notes";
import { ButtonLink } from "@/components/ui/button";

export default async function IncidentDetail({ params }: PageProps<"/[locale]/admin/incidents/[id]">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const db = createSupabaseAdmin()!;
  const { data: inc } = await db.from("incidents").select("*, reservations(id, reference, status), customers(id, full_name, email)").eq("id", id).maybeSingle();
  if (!inc) notFound();
  const [{ data: evidence }, { data: notes }, { data: auditRows }, { data: payments }, { data: captures }] = await Promise.all([
    db.from("incident_evidence").select("*").eq("incident_id", id).order("created_at"),
    db.from("internal_notes").select("id, body, created_at, profiles:author_id(full_name, email)").eq("entity_type", "incident").eq("entity_id", id).order("created_at", { ascending: false }),
    db.from("audit_logs").select("id, action, actor_email, created_at").eq("entity_type", "incident").eq("entity_id", id).order("created_at", { ascending: false }).limit(40),
    db.from("payments").select("id, amount_cents, status, created_at").eq("incident_id", id),
    db.from("deposit_captures").select("id, amount_cents, status, created_at, failure_message").eq("incident_id", id),
  ]);
  const one = <T,>(x: unknown) => (Array.isArray(x) ? x[0] : x) as T;
  const r = one<{ id: string; reference: string; status: string }>(inc.reservations);
  const c = one<{ id: string; full_name: string | null; email: string }>(inc.customers);
  const ev = evidence ?? [];
  const { data: signed } = ev.length ? await db.storage.from("incident-evidence").createSignedUrls(ev.map((e) => e.storage_path), 600) : { data: [] };
  const labels = incidentStatusLabels(locale);
  const types = incidentTypeLabels(locale);
  const windowOver = Boolean(inc.response_due_at && new Date(inc.response_due_at).getTime() < nowMs());
  const locked = !["reported", "under_review", "awaiting_renter_response", "disputed"].includes(inc.status);

  return (
    <AdminPage
      title={`${inc.reference} · ${types[inc.type] ?? inc.type}`}
      description={<><Link href={`/${locale}/admin/incidents`} className="hover:text-paper">← {t("Incidents", "Incidents")}</Link> · <Link href={`/${locale}/admin/reservations/${r?.id}`} className="hover:text-paper">{r?.reference}</Link> · <Link href={`/${locale}/admin/renters/${c?.id}`} className="hover:text-paper">{c?.full_name || c?.email}</Link></>}
      actions={<Badge tone={incidentTone(inc.status)}>{labels[inc.status] ?? inc.status}</Badge>}
    >
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title={t("Étapes", "Steps")}>
            <ol className="mb-5 space-y-1.5 text-sm">
              {[
                { ok: ev.length > 0, l: t(`Preuves (${ev.length})`, `Evidence (${ev.length})`) },
                { ok: Boolean(inc.basis_confirmed_at), l: t("Base confirmée (clause, calcul)", "Basis confirmed (clause, calculation)") },
                { ok: Boolean(inc.renter_notified_at), l: inc.renter_notified_at ? t(`Locataire avisé le ${formatDateTime(inc.renter_notified_at, locale, "PP p")}`, `Renter notified ${formatDateTime(inc.renter_notified_at, locale, "PP p")}`) : t("Locataire avisé", "Renter notified") },
                { ok: Boolean(inc.renter_responded_at) || windowOver, l: inc.renter_responded_at ? t("Réponse reçue", "Response received") : inc.response_due_at ? t(`Délai de réponse : ${formatDateTime(inc.response_due_at, locale, "PP p")}`, `Response due: ${formatDateTime(inc.response_due_at, locale, "PP p")}`) : t("Réponse du locataire", "Renter's response") },
                { ok: ["approved_for_charge", "charge_submitted", "charge_successful"].includes(inc.status), l: t("Approuvé pour facturation", "Approved for charge") },
                { ok: inc.status === "charge_successful", l: t("Paiement confirmé par Stripe", "Payment confirmed by Stripe") },
              ].map((s, i) => <li key={i} className={s.ok ? "text-ok" : "text-silver"}>{s.ok ? "✓" : "○"} {s.l}</li>)}
            </ol>
            <IncidentWorkflow locale={locale} incident={{ id: inc.id, status: inc.status, basisConfirmed: Boolean(inc.basis_confirmed_at), notified: Boolean(inc.renter_notified_at), responded: Boolean(inc.renter_responded_at), windowOver }} />
            {inc.status === "approved_for_charge" && (
              <div className="mt-5 space-y-2 border-t border-line pt-5 text-sm text-silver">
                <p>{t("Deux façons de percevoir ce montant :", "Two ways to collect this amount:")}</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>{t("Prélever sur le dépôt (si la préautorisation est active) depuis la réservation.", "Capture from the deposit (if the hold is active) from the reservation.")} <Link href={`/${locale}/admin/reservations/${r?.id}`} className="text-paper underline underline-offset-4">{r?.reference}</Link></li>
                  <li>{t("Le locataire peut payer depuis son espace client (bouton Payer sur l'incident).", "The renter can pay from their dashboard (Pay button on the incident).")}</li>
                </ul>
              </div>
            )}
          </Panel>

          <Panel title={t("Faits et frais", "Facts and charge")}>
            <IncidentEditor locale={locale} locked={locked} incident={{ id: inc.id, description: inc.description, contract_clause: inc.contract_clause, proposed: centsToInput(inc.proposed_charge_cents), charge_calculation: inc.charge_calculation }} />
          </Panel>

          <Panel title={t("Réponse du locataire", "Renter's response")}>
            {inc.renter_response ? <p className="whitespace-pre-wrap text-sm text-paper">{inc.renter_response}</p> : <p className="text-sm text-silver-2">{t("Aucune réponse.", "No response.")}</p>}
          </Panel>

          <Panel title={t("Preuves", "Evidence")}>
            <div className="mb-5"><EvidenceUpload incidentId={inc.id} locale={locale} /></div>
            {ev.length === 0 ? <p className="text-sm text-silver-2">{t("Aucune preuve.", "No evidence.")}</p> : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {ev.map((e, i) => {
                  const url = signed?.[i]?.signedUrl;
                  return (
                    <li key={e.id} className="text-xs text-silver">
                      {url && e.mime_type?.startsWith("image/") ? <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={e.description ?? e.kind} className="aspect-[4/3] w-full rounded-sm object-cover" loading="lazy" /></a>
                        : url ? <a href={url} target="_blank" rel="noopener noreferrer" className="flex aspect-[4/3] items-center justify-center rounded-sm border border-line text-paper">PDF</a> : null}
                      <p className="mt-1">{e.kind}{e.description ? ` · ${e.description}` : ""}</p>
                    </li>
                  );
                })}
              </ul>
            )}
            {inc.inspection_id && <ButtonLink href={`/${locale}/admin/inspections/${r?.id}/return`} variant="ghost" size="sm" className="mt-4">{t("Voir l'inspection liée", "View linked inspection")}</ButtonLink>}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title={t("Résumé", "Summary")}>
            <DefinitionList items={[
              { term: t("Frais proposés", "Proposed charge"), value: inc.proposed_charge_cents != null ? formatMoney(inc.proposed_charge_cents, locale, { decimals: true }) : "—" },
              { term: t("Perçu", "Collected"), value: inc.charged_cents > 0 ? formatMoney(inc.charged_cents, locale, { decimals: true }) : "—" },
              { term: t("Survenu", "Occurred"), value: inc.occurred_at ? formatDateTime(inc.occurred_at, locale, "PP p") : "—" },
              { term: t("Créé", "Created"), value: formatDateTime(inc.created_at, locale, "PP p") },
            ]} />
            {(captures ?? []).map((cp) => <p key={cp.id} className="mt-3 text-xs text-silver">{t("Prélèvement sur dépôt", "Deposit capture")} {formatMoney(cp.amount_cents, locale, { decimals: true })} · {cp.status}{cp.failure_message ? ` · ${cp.failure_message}` : ""}</p>)}
            {(payments ?? []).map((p) => <p key={p.id} className="mt-3 text-xs text-silver">{t("Paiement du locataire", "Renter payment")} {formatMoney(p.amount_cents, locale, { decimals: true })} · {p.status}</p>)}
            <Notice className="mt-4">{t("La plateforme ne détermine pas la responsabilité. Les décisions restent celles du personnel, sur la base des preuves et du contrat.", "The platform does not determine liability. Decisions remain staff's, based on evidence and the agreement.")}</Notice>
          </Panel>
          <Panel title={t("Notes internes", "Internal notes")}>
            <NotesBox entityType="incident" entityId={inc.id} locale={locale} notes={(notes ?? []).map((n) => { const a = one<{ full_name: string | null; email: string } | null>(n.profiles); return { id: n.id, body: n.body, meta: `${a?.full_name || a?.email || ""} · ${formatDateTime(n.created_at, locale, "PP p")}` }; })} />
          </Panel>
          <Panel title={t("Journal d'audit", "Audit log")}>
            <ul className="space-y-1.5 text-xs text-silver">{(auditRows ?? []).map((a) => <li key={a.id}><span className="text-paper">{a.action}</span> · {a.actor_email ?? "system"} · {formatDateTime(a.created_at, locale, "PP p")}</li>)}</ul>
          </Panel>
        </div>
      </div>
    </AdminPage>
  );
}
