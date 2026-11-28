"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveReservation, cancelReservation, editReservationDates, rejectReservation, setReservationStatus, clearChangeRequest } from "@/lib/actions/admin/reservations";
import { ConfirmAction } from "./confirm-action";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";
import type { ReservationStatus } from "@/lib/types";

export function ReservationActions({ id, status, locale, documentsApproved, hasChangeRequest, local }: { id: string; status: ReservationStatus; locale: Locale; documentsApproved: boolean; hasChangeRequest: boolean; local: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string } }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const errors: Record<string, string> = {
    documents_not_approved: t("Les documents requis ne sont pas tous approuvés. Indiquez une justification (10 caractères min.) pour approuver quand même.", "Required documents are not all approved. Enter a justification (10+ characters) to approve anyway."),
    dates_unavailable: t("Ces dates ne sont plus disponibles.", "These dates are no longer available."),
    reason_required: t("Une raison est requise.", "A reason is required."),
    invalid_status: t("Action impossible dans ce statut.", "Not allowed in the current status."),
    release_deposit_first: t("Libérez ou réglez d'abord la préautorisation du dépôt.", "Release or settle the deposit hold first."),
    payment_or_agreement_missing: t("Le paiement de la location et le contrat signé sont obligatoires.", "Rental payment and a signed agreement are required."),
    deposit_or_inspection_missing: t("Dépôt non autorisé ou inspection de départ manquante. Justifiez (10 caractères min.) pour continuer.", "Deposit not authorized or pickup inspection missing. Justify (10+ characters) to continue."),
    return_inspection_missing: t("Inspection de retour manquante. Justifiez (10 caractères min.) pour continuer.", "Return inspection missing. Justify (10+ characters) to continue."),
    already_paid_adjust_manually: t("Déjà payée : modifiez les dates sans recalculer, puis gérez l'écart par remboursement ou paiement additionnel.", "Already paid: change dates without repricing, then handle the difference with a refund or extra payment."),
  };
  const cancel = t("Annuler", "Cancel");
  return (
    <div className="flex flex-wrap gap-3">
      {["requested", "pending_verification", "pending_approval"].includes(status) && (
        <ConfirmAction
          variant="primary"
          label={t("Approuver", "Approve")}
          title={t("Approuver la réservation", "Approve reservation")}
          description={documentsApproved ? t("Le locataire recevra un courriel pour payer la location et signer le contrat.", "The renter will be emailed to pay the rental and sign the agreement.") : t("Attention : tous les documents requis ne sont pas approuvés.", "Warning: not all required documents are approved.")}
          reasonLabel={documentsApproved ? undefined : t("Justification de l'exception", "Justification for the exception")}
          reasonMin={10}
          confirmLabel={t("Approuver", "Approve")}
          cancelLabel={cancel}
          action={(r) => approveReservation(id, r || undefined)}
          errorMessages={errors}
        />
      )}
      {["requested", "pending_verification", "pending_approval", "pending_payment"].includes(status) && (
        <ConfirmAction variant="danger" label={t("Refuser", "Reject")} title={t("Refuser la demande", "Reject request")} description={t("Le motif est envoyé au locataire.", "The reason is sent to the renter.")} reasonLabel={t("Motif", "Reason")} confirmLabel={t("Refuser", "Reject")} cancelLabel={cancel} action={(r) => rejectReservation(id, r)} errorMessages={errors} />
      )}
      {status === "confirmed" && <ConfirmAction variant="primary" label={t("Remettre la voiture", "Hand over car")} title={t("Démarrer la location", "Start rental")} description={t("Exige le paiement, le contrat signé, le dépôt autorisé et l'inspection de départ.", "Requires payment, signed agreement, authorized deposit and pickup inspection.")} reasonLabel={t("Justification si une exigence manque (facultatif)", "Justification if a requirement is missing (optional)")} reasonMin={0} confirmLabel={t("Démarrer", "Start")} cancelLabel={cancel} action={(r) => setReservationStatus(id, "active", r)} errorMessages={errors} />}
      {status === "active" && <ConfirmAction variant="primary" label={t("Clore la location", "Complete rental")} title={t("Clore la location", "Complete rental")} description={t("Exige l'inspection de retour.", "Requires the return inspection.")} reasonLabel={t("Justification si l'inspection manque (facultatif)", "Justification if inspection is missing (optional)")} reasonMin={0} confirmLabel={t("Clore", "Complete")} cancelLabel={cancel} action={(r) => setReservationStatus(id, "completed", r)} errorMessages={errors} />}
      {["confirmed", "active", "completed"].includes(status) && <ConfirmAction label={t("Marquer en litige", "Mark disputed")} title={t("Marquer en litige", "Mark disputed")} confirmLabel={t("Confirmer", "Confirm")} cancelLabel={cancel} action={() => setReservationStatus(id, "disputed")} errorMessages={errors} />}
      {status === "disputed" && <ConfirmAction label={t("Litige réglé", "Dispute resolved")} title={t("Clore le litige", "Close dispute")} confirmLabel={t("Confirmer", "Confirm")} cancelLabel={cancel} action={() => setReservationStatus(id, "completed")} errorMessages={errors} />}
      {!["completed", "cancelled", "rejected", "active"].includes(status) && (
        <ConfirmAction variant="danger" label={t("Annuler la réservation", "Cancel reservation")} title={t("Annuler la réservation", "Cancel reservation")} description={t("Les remboursements se font séparément dans la section Paiements.", "Refunds are handled separately in the Payments section.")} reasonLabel={t("Motif", "Reason")} acknowledge={t("Je confirme l'annulation.", "I confirm the cancellation.")} confirmLabel={t("Annuler la réservation", "Cancel reservation")} cancelLabel={t("Retour", "Back")} action={(r) => cancelReservation(id, r)} errorMessages={errors} />
      )}
      {hasChangeRequest && <ConfirmAction variant="ghost" label={t("Demande traitée", "Request handled")} title={t("Marquer la demande comme traitée", "Mark request handled")} confirmLabel={t("Confirmer", "Confirm")} cancelLabel={cancel} action={() => clearChangeRequest(id)} />}
      {!["completed", "cancelled", "rejected"].includes(status) && <EditDates id={id} locale={locale} local={local} errors={errors} />}
    </div>
  );
}

function EditDates({ id, locale, local, errors }: { id: string; locale: Locale; local: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string }; errors: Record<string, string> }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ...local, reprice: true, why: "" });
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!open) return <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>{t("Modifier les dates", "Edit dates")}</Button>;
  return (
    <div className="mt-2 w-full space-y-4 rounded-sm border border-line p-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t("Départ", "Pickup")} htmlFor="ed-pd"><Input id="ed-pd" type="date" value={f.pickupDate} onChange={(e) => setF({ ...f, pickupDate: e.target.value })} /></Field>
        <Field label={t("Heure", "Time")} htmlFor="ed-pt"><Input id="ed-pt" type="time" value={f.pickupTime} onChange={(e) => setF({ ...f, pickupTime: e.target.value })} /></Field>
        <Field label={t("Retour", "Return")} htmlFor="ed-rd"><Input id="ed-rd" type="date" value={f.returnDate} onChange={(e) => setF({ ...f, returnDate: e.target.value })} /></Field>
        <Field label={t("Heure", "Time")} htmlFor="ed-rt"><Input id="ed-rt" type="time" value={f.returnTime} onChange={(e) => setF({ ...f, returnTime: e.target.value })} /></Field>
      </div>
      <Checkbox checked={f.reprice} onChange={(e) => setF({ ...f, reprice: e.target.checked })} label={t("Recalculer le prix (non payé seulement)", "Recalculate price (unpaid only)")} />
      <Field label={t("Raison (journal d'audit)", "Reason (audit log)")} htmlFor="ed-why"><Textarea id="ed-why" rows={2} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} /></Field>
      {err && <Notice tone="danger">{errors[err] ?? err}</Notice>}
      <div className="flex gap-3">
        <Button type="button" size="sm" loading={pending} disabled={f.why.trim().length < 3} onClick={() => start(async () => { const r = await editReservationDates(id, f); if (r.ok) { setOpen(false); router.refresh(); } else setErr(r.error); })}>{t("Enregistrer", "Save")}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("Fermer", "Close")}</Button>
      </div>
    </div>
  );
}
