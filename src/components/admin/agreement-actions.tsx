"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { countersignAgreement, generateAgreement, voidAgreement } from "@/lib/actions/agreements";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import { ConfirmAction } from "./confirm-action";
import type { Locale } from "@/lib/i18n/config";

export function AgreementActions({ reservationId, agreement, locale, canGenerate, hasStaffSig }: { reservationId: string; agreement: { id: string; status: string } | null; locale: Locale; canGenerate: boolean; hasStaffSig: boolean }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "warn" | "danger" | "ok"; text: string } | null>(null);
  const errors: Record<string, string> = {
    no_active_template: t("Aucun modèle de contrat actif. Activez-en un dans Contenu.", "No active agreement template. Activate one under Content."),
    already_signed: t("Le contrat est déjà signé : annulez-le d'abord.", "The agreement is already signed: void it first."),
    invalid_status: t("Statut de réservation incompatible.", "Reservation status does not allow this."),
    reason_required: t("Motif de 10 caractères minimum.", "Reason of at least 10 characters."),
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {agreement?.status !== "signed" && (
          <Button type="button" size="sm" variant="secondary" disabled={!canGenerate} loading={pending} onClick={() => start(async () => {
            const res = await generateAgreement(reservationId);
            if (!res.ok) setMsg({ tone: "danger", text: errors[res.error] ?? res.error });
            else if (res.data?.missing.length) setMsg({ tone: "warn", text: t(`Généré, mais des champs sont vides : ${res.data.missing.join(", ")}. Complétez-les puis régénérez.`, `Generated, but some fields are empty: ${res.data.missing.join(", ")}. Fill them in and regenerate.`) });
            else setMsg({ tone: "ok", text: t("Contrat généré et disponible pour le locataire.", "Agreement generated and available to the renter.") });
            router.refresh();
          })}>{agreement ? t("Régénérer", "Regenerate") : t("Générer le contrat", "Generate agreement")}</Button>
        )}
        {agreement?.status === "signed" && !hasStaffSig && (
          <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => start(async () => { const res = await countersignAgreement(agreement.id); if (!res.ok) setMsg({ tone: "danger", text: res.error }); router.refresh(); })}>{t("Contresigner", "Countersign")}</Button>
        )}
        {agreement && (
          <ConfirmAction
            label={t("Annuler le contrat", "Void agreement")}
            variant="danger"
            title={t("Annuler ce contrat?", "Void this agreement?")}
            description={t("Le contrat reste conservé à des fins d'historique. Le locataire devra signer une nouvelle version.", "The agreement is kept for the record. The renter will need to sign a new version.")}
            reasonLabel={t("Motif", "Reason")}
            reasonMin={10}
            confirmLabel={t("Annuler le contrat", "Void agreement")}
            cancelLabel={t("Retour", "Back")}
            errorMessages={errors}
            action={(reason) => voidAgreement(agreement.id, reason)}
          />
        )}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </div>
  );
}
