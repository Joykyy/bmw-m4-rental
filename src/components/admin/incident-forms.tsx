"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveIncidentCharge, confirmIncidentBasis, createIncident, notifyRenterOfIncident, setIncidentStatus, updateIncident } from "@/lib/actions/admin/incidents";
import { directUpload } from "@/lib/direct-upload";
import { uploadErrors } from "@/components/site/document-upload";
import type { Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { ConfirmAction } from "./confirm-action";

const mk = (locale: Locale) => (fr: string, en: string) => (locale === "fr" ? fr : en);

export function incidentTypeLabels(locale: Locale): Record<string, string> {
  const t = mk(locale);
  return { damage: t("Dommage", "Damage"), excess_mileage: t("Kilométrage excédentaire", "Excess mileage"), late_return: t("Retour tardif", "Late return"), cleaning: t("Nettoyage", "Cleaning"), lost_key: t("Clé perdue", "Lost key"), fuel: t("Carburant", "Fuel"), other: t("Autre", "Other") };
}

function errs(locale: Locale): Record<string, string> {
  const t = mk(locale);
  return {
    invalid: t("Vérifiez les champs (description de 10 caractères minimum).", "Check the fields (description of at least 10 characters)."),
    invalid_amount: t("Montant invalide.", "Invalid amount."),
    locked: t("L'incident ne peut plus être modifié à ce stade.", "The incident can no longer be edited at this stage."),
    evidence_required: t("Ajoutez au moins une preuve.", "Add at least one piece of evidence."),
    basis_incomplete: t("Clause du contrat, calcul et montant requis.", "Contract clause, calculation and amount required."),
    basis_not_confirmed: t("Confirmez d'abord la base de la réclamation.", "Confirm the basis of the claim first."),
    renter_not_notified: t("Avisez d'abord le locataire.", "Notify the renter first."),
    awaiting_response: t("Le délai de réponse du locataire n'est pas écoulé.", "The renter's response window has not ended."),
    reason_required: t("Ajoutez une note.", "Add a note."),
    invalid_status: t("Statut incompatible.", "Status does not allow this."),
    charge_in_progress: t("Un prélèvement est en cours.", "A charge is in progress."),
    some_rejected: t("Certains fichiers ont été refusés.", "Some files were rejected."),
    bad_type: t("Fichiers refusés (images ou PDF, 25 Mo max).", "Files rejected (images or PDF, 25 MB max)."),
  };
}

export function NewIncidentForm({ locale, reservations, defaultReservation, inspectionId }: { locale: Locale; reservations: { id: string; label: string }[]; defaultReservation?: string; inspectionId?: string }) {
  const t = mk(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof createIncident>> | null, fd: FormData) => {
    const r = await createIncident(prev, fd);
    if (r.ok && r.data) router.push(`/${locale}/admin/incidents/${r.data.id}`);
    return r;
  }, null);
  const types = incidentTypeLabels(locale);
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      {inspectionId && <input type="hidden" name="inspection_id" value={inspectionId} />}
      <Field label={t("Réservation", "Reservation")} htmlFor="inc-res"><Select id="inc-res" name="reservation_id" defaultValue={defaultReservation} required>{reservations.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select></Field>
      <Field label={t("Type", "Type")} htmlFor="inc-type"><Select id="inc-type" name="type" required>{Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      <Field label={t("Survenu le", "Occurred at")} htmlFor="inc-when"><Input id="inc-when" name="occurred_at" type="datetime-local" /></Field>
      <Field label={t("Frais proposés ($, facultatif)", "Proposed charge ($, optional)")} htmlFor="inc-amt"><Input id="inc-amt" name="proposed_charge" inputMode="decimal" /></Field>
      <Field label={t("Description factuelle", "Factual description")} htmlFor="inc-desc" className="sm:col-span-2"><Textarea id="inc-desc" name="description" required /></Field>
      <Field label={t("Clause du contrat applicable", "Applicable contract clause")} htmlFor="inc-clause" hint={t("Ex. : « 6. Frais : nettoyage excessif »", "e.g. \"6. Charges: excessive cleaning\"")}><Input id="inc-clause" name="contract_clause" /></Field>
      <Field label={t("Calcul des frais", "Charge calculation")} htmlFor="inc-calc" hint={t("Ex. : soumission de carrosserie no 123, 2 h × 95 $", "e.g. body shop quote #123, 2 h × $95")}><Input id="inc-calc" name="charge_calculation" /></Field>
      {state && !state.ok && <Notice tone="danger" className="sm:col-span-2">{errs(locale)[state.error] ?? state.error}</Notice>}
      <div className="sm:col-span-2"><Button type="submit" loading={pending}>{t("Créer l'incident", "Create incident")}</Button></div>
    </form>
  );
}

export function IncidentEditor({ incident, locale, locked }: { incident: { id: string; description: string; contract_clause: string | null; proposed: string; charge_calculation: string | null }; locale: Locale; locked: boolean }) {
  const t = mk(locale);
  const router = useRouter();
  const [v, setV] = useState({ description: incident.description, contractClause: incident.contract_clause ?? "", proposedCharge: incident.proposed, chargeCalculation: incident.charge_calculation ?? "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await updateIncident(incident.id, v); setMsg(r.ok ? { ok: true, text: t("Enregistré.", "Saved.") } : { ok: false, text: errs(locale)[r.error] ?? r.error }); if (r.ok) router.refresh(); }); }}>
      <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Description", "Description")} htmlFor="ie-desc" className="sm:col-span-2"><Textarea id="ie-desc" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <Field label={t("Clause du contrat", "Contract clause")} htmlFor="ie-clause"><Input id="ie-clause" value={v.contractClause} onChange={(e) => setV({ ...v, contractClause: e.target.value })} /></Field>
        <Field label={t("Frais proposés ($)", "Proposed charge ($)")} htmlFor="ie-amt"><Input id="ie-amt" inputMode="decimal" value={v.proposedCharge} onChange={(e) => setV({ ...v, proposedCharge: e.target.value })} /></Field>
        <Field label={t("Calcul", "Calculation")} htmlFor="ie-calc" className="sm:col-span-2"><Textarea id="ie-calc" rows={3} value={v.chargeCalculation} onChange={(e) => setV({ ...v, chargeCalculation: e.target.value })} /></Field>
      </fieldset>
      {!locked && <p className="text-xs text-silver-2">{t("Modifier les faits annule la confirmation de la base et exige d'aviser de nouveau le locataire.", "Changing the facts clears the basis confirmation and requires notifying the renter again.")}</p>}
      <div className="flex items-center gap-3">{!locked && <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("Enregistrer", "Save")}</Button>}{msg && <Notice tone={msg.ok ? "ok" : "danger"}>{msg.text}</Notice>}</div>
    </form>
  );
}

export function EvidenceUpload({ incidentId, locale }: { incidentId: string; locale: Locale }) {
  const t = mk(locale);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_10rem] sm:items-end" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      start(async () => {
        const res = await directUpload("incident_evidence", { incidentId }, files, { evidenceKind: String(fd.get("kind")), description: String(fd.get("description") || "") || undefined });
        if (!res.ok) setError(res.error);
        else { setError(res.rejected ? "some_rejected" : null); form.reset(); }
        router.refresh();
      });
    }}>
      <div><Label htmlFor="ev-files">{t("Fichiers", "Files")}</Label><input id="ev-files" name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="block w-full text-sm text-silver file:mr-4 file:rounded-sm file:border file:border-line file:bg-graphite file:px-4 file:py-2 file:text-xs file:uppercase file:tracking-[0.14em] file:text-paper" /></div>
      <Field label={t("Type", "Type")} htmlFor="ev-kind"><Select id="ev-kind" name="kind"><option value="photo">{t("Photo", "Photo")}</option><option value="estimate">{t("Soumission", "Estimate")}</option><option value="receipt">{t("Facture", "Receipt")}</option><option value="inspection">{t("Inspection", "Inspection")}</option><option value="document">{t("Document", "Document")}</option></Select></Field>
      <Input name="description" placeholder={t("Description (facultatif)", "Description (optional)")} aria-label={t("Description", "Description")} />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("Téléverser", "Upload")}</Button>
      {error && <Notice tone="danger" className="sm:col-span-2">{errs(locale)[error] ?? uploadErrors(locale)[error] ?? error}</Notice>}
    </form>
  );
}

export function IncidentWorkflow({ incident, locale }: { incident: { id: string; status: string; basisConfirmed: boolean; notified: boolean; responded: boolean; windowOver: boolean }; locale: Locale }) {
  const t = mk(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const e = errs(locale);
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => start(async () => { const r = await fn(); if (r.ok) { setError(null); router.refresh(); } else setError(r.error); });
  const s = incident.status;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {!incident.basisConfirmed && <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => run(() => confirmIncidentBasis(incident.id))}>{t("Confirmer la base (clause, calcul, preuves)", "Confirm basis (clause, calculation, evidence)")}</Button>}
        {["reported", "under_review", "disputed"].includes(s) && <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => run(() => notifyRenterOfIncident(incident.id))}>{incident.notified ? t("Aviser de nouveau le locataire", "Notify the renter again") : t("Aviser le locataire", "Notify the renter")}</Button>}
        {["awaiting_renter_response", "under_review", "disputed", "charge_failed"].includes(s) && (
          <ConfirmAction
            label={t("Approuver pour facturation", "Approve for charge")}
            disabled={!incident.basisConfirmed || !incident.notified || (!incident.responded && !incident.windowOver)}
            title={t("Approuver les frais?", "Approve the charge?")}
            description={t("Cette étape ne prélève rien. Elle permet ensuite de prélever sur le dépôt ou de demander le paiement au locataire.", "This step charges nothing. It then allows capturing from the deposit or requesting payment from the renter.")}
            reasonLabel={t("Justification (tenez compte de la réponse du locataire)", "Justification (consider the renter's response)")}
            reasonMin={10}
            acknowledge={t("Les frais sont prévus au contrat, documentés et proportionnés.", "The charge is provided for in the agreement, documented and proportionate.")}
            confirmLabel={t("Approuver", "Approve")}
            cancelLabel={t("Annuler", "Cancel")}
            errorMessages={e}
            action={(note) => approveIncidentCharge(incident.id, note)}
          />
        )}
        {s !== "resolved" && s !== "charge_submitted" && (
          <ConfirmAction label={t("Clore", "Resolve")} variant="ghost" title={t("Clore l'incident?", "Resolve the incident?")} reasonLabel={t("Résolution", "Resolution")} reasonMin={5} confirmLabel={t("Clore", "Resolve")} cancelLabel={t("Annuler", "Cancel")} errorMessages={e} action={(note) => setIncidentStatus(incident.id, "resolved", note)} />
        )}
      </div>
      {!incident.responded && incident.notified && !incident.windowOver && <p className="text-xs text-silver-2">{t("En attente de la réponse du locataire.", "Waiting for the renter's response.")}</p>}
      {error && <Notice tone="danger">{e[error] ?? error}</Notice>}
    </div>
  );
}
