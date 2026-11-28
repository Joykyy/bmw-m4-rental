"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getDocumentUrl } from "@/lib/actions/documents";
import { requestMoreDocuments, reviewDocument, setRenterVerification } from "@/lib/actions/admin/renters";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { ConfirmAction } from "./confirm-action";
import type { Locale } from "@/lib/i18n/config";

function makeT(locale: Locale) {
  return (fr: string, en: string) => (locale === "fr" ? fr : en);
}

function errorText(locale: Locale): Record<string, string> {
  const t = makeT(locale);
  return {
    reason_required: t("Indiquez un motif (3 caractères minimum).", "Give a reason (at least 3 characters)."),
    invalid_date: t("Date invalide.", "Invalid date."),
    already_expired: t("Ce document est déjà expiré.", "This document has already expired."),
    documents_not_approved: t("Tous les documents requis doivent d'abord être approuvés.", "All required documents must be approved first."),
    forbidden: t("Action non autorisée.", "Not allowed."),
  };
}

/** Opens the private file through a 5-minute signed URL; each view is audited. */
export function ViewDocumentButton({ documentId, locale }: { documentId: string; locale: Locale }) {
  const t = makeT(locale);
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" loading={pending} onClick={() => start(async () => {
        const res = await getDocumentUrl(documentId);
        if (res.ok) window.open(res.url, "_blank", "noopener,noreferrer");
        else setErr(true);
      })}>{t("Voir", "View")}</Button>
      {err && <span className="text-xs text-danger">{t("Lien indisponible", "Link unavailable")}</span>}
    </>
  );
}

export function DocumentDecision({ documentId, locale, defaultExpiry, needsExpiry }: { documentId: string; locale: Locale; defaultExpiry?: string | null; needsExpiry: boolean }) {
  const t = makeT(locale);
  const router = useRouter();
  const [expiry, setExpiry] = useState(defaultExpiry ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const errors = errorText(locale);
  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor={`exp-${documentId}`}>{t("Expire le", "Expires on")}{needsExpiry ? " *" : ""}</Label>
          <Input id={`exp-${documentId}`} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="h-9 w-44" />
        </div>
        <Button type="button" size="sm" loading={pending} disabled={needsExpiry && !expiry} onClick={() => start(async () => {
          const res = await reviewDocument(documentId, { decision: "approved", expiresOn: expiry || undefined });
          if (res.ok) { setError(null); router.refresh(); } else setError(res.error);
        })}>{t("Approuver", "Approve")}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => start(async () => {
          const res = await reviewDocument(documentId, { decision: "under_review" });
          if (res.ok) router.refresh(); else setError(res.error);
        })}>{t("Marquer en examen", "Mark under review")}</Button>
        <ConfirmAction
          label={t("Refuser", "Reject")}
          variant="danger"
          title={t("Refuser ce document?", "Reject this document?")}
          description={t("Le locataire recevra le motif par courriel et pourra téléverser un nouveau document.", "The renter receives the reason by email and can upload a new document.")}
          reasonLabel={t("Motif (visible par le locataire)", "Reason (shown to the renter)")}
          confirmLabel={t("Refuser", "Reject")}
          cancelLabel={t("Annuler", "Cancel")}
          errorMessages={errors}
          action={(reason) => reviewDocument(documentId, { decision: "rejected", reason })}
        />
      </div>
      {error && <Notice tone="danger">{errors[error] ?? error}</Notice>}
    </div>
  );
}

export function RenterDecisions({ customerId, locale, canApprove }: { customerId: string; locale: Locale; canApprove: boolean }) {
  const t = makeT(locale);
  const errors = errorText(locale);
  return (
    <div className="flex flex-wrap gap-3">
      <ConfirmAction
        label={t("Approuver le locataire", "Approve renter")}
        variant="primary"
        disabled={!canApprove}
        title={t("Approuver ce locataire?", "Approve this renter?")}
        description={t("Confirme que vous avez examiné chaque document requis.", "Confirms you reviewed every required document.")}
        acknowledge={t("J'ai vérifié l'identité, le permis et l'assurance.", "I checked identity, licence and insurance.")}
        confirmLabel={t("Approuver", "Approve")}
        cancelLabel={t("Annuler", "Cancel")}
        errorMessages={errors}
        action={() => setRenterVerification(customerId, "approved")}
      />
      <ConfirmAction
        label={t("Demander d'autres documents", "Request more documents")}
        title={t("Demander d'autres documents", "Request more documents")}
        description={t("Le locataire reçoit votre message par courriel. N'y mettez aucun renseignement sensible.", "The renter receives your message by email. Do not include sensitive details.")}
        reasonLabel={t("Message au locataire", "Message to the renter")}
        confirmLabel={t("Envoyer", "Send")}
        cancelLabel={t("Annuler", "Cancel")}
        errorMessages={errors}
        action={(reason) => requestMoreDocuments(customerId, reason)}
      />
      <ConfirmAction
        label={t("Refuser le locataire", "Reject renter")}
        variant="danger"
        title={t("Refuser ce locataire?", "Reject this renter?")}
        description={t("Les réservations existantes ne sont pas modifiées : refusez-les séparément au besoin.", "Existing reservations are not changed: reject them separately if needed.")}
        reasonLabel={t("Motif interne", "Internal reason")}
        confirmLabel={t("Refuser", "Reject")}
        cancelLabel={t("Annuler", "Cancel")}
        errorMessages={errors}
        action={(reason) => setRenterVerification(customerId, "rejected", reason)}
      />
    </div>
  );
}
