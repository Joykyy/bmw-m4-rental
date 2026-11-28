import type { ReservationStatus } from "./types";

export const reservationTone: Record<ReservationStatus, "neutral" | "ok" | "warn" | "danger" | "gold" | "info"> = {
  draft: "neutral",
  requested: "info",
  pending_verification: "warn",
  pending_approval: "warn",
  pending_payment: "gold",
  confirmed: "ok",
  active: "ok",
  completed: "neutral",
  cancelled: "neutral",
  rejected: "danger",
  disputed: "danger",
};

export function incidentStatusLabels(locale: "fr" | "en"): Record<string, string> {
  return locale === "fr"
    ? { reported: "Signalé", under_review: "En examen", awaiting_renter_response: "En attente du locataire", approved_for_charge: "Approuvé pour facturation", charge_submitted: "Prélèvement en cours", charge_successful: "Payé (confirmé par Stripe)", charge_failed: "Prélèvement échoué", disputed: "Contesté", resolved: "Clos" }
    : { reported: "Reported", under_review: "Under review", awaiting_renter_response: "Awaiting renter", approved_for_charge: "Approved for charge", charge_submitted: "Charge in progress", charge_successful: "Paid (confirmed by Stripe)", charge_failed: "Charge failed", disputed: "Disputed", resolved: "Resolved" };
}

export const incidentTone = (s: string) => (s === "charge_successful" || s === "resolved" ? "ok" : s === "charge_failed" || s === "disputed" ? "danger" : s === "awaiting_renter_response" || s === "approved_for_charge" ? "warn" : "neutral") as "ok" | "danger" | "warn" | "neutral";
