import type { Locale } from "@/lib/i18n/config";
import type { DocType } from "@/lib/verification";

export const DOC_TYPES: DocType[] = ["drivers_licence_front", "drivers_licence_back", "proof_of_insurance", "faq27_endorsement", "additional_driver_licence", "other"];

export function docLabels(locale: Locale): Record<DocType, string> {
  return locale === "fr"
    ? { drivers_licence_front: "Permis de conduire (recto)", drivers_licence_back: "Permis de conduire (verso)", proof_of_insurance: "Preuve d'assurance automobile", faq27_endorsement: "Avenant F.A.Q. no 27", additional_driver_licence: "Permis du conducteur additionnel", other: "Autre document" }
    : { drivers_licence_front: "Driver's licence (front)", drivers_licence_back: "Driver's licence (back)", proof_of_insurance: "Proof of auto insurance", faq27_endorsement: "Q.E.F. No. 27 endorsement", additional_driver_licence: "Additional driver's licence", other: "Other document" };
}

export function docStatusLabels(locale: Locale): Record<string, string> {
  return locale === "fr"
    ? { not_submitted: "Non soumis", submitted: "Soumis", under_review: "En examen", approved: "Approuvé", rejected: "Refusé", expired: "Expiré" }
    : { not_submitted: "Not submitted", submitted: "Submitted", under_review: "Under review", approved: "Approved", rejected: "Rejected", expired: "Expired" };
}

export const docTone = (s: string) => (s === "approved" ? "ok" : s === "rejected" || s === "expired" ? "danger" : s === "not_submitted" ? "warn" : "neutral") as "ok" | "danger" | "warn" | "neutral";
