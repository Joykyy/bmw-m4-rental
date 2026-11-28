import type { Locale } from "@/lib/i18n/config";
import type { ReservationDetail } from "@/lib/data/admin-reservation";
import { Panel } from "./ui";

/* Phase 4/5 replace these with full payment, deposit and agreement controls. */
export function PaymentsPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  return <Panel title={locale === "fr" ? "Paiements" : "Payments"}><p className="text-sm text-silver">{detail.payments.length}</p></Panel>;
}
export function DepositPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  return <Panel title={locale === "fr" ? "Dépôt" : "Deposit"}><p className="text-sm text-silver">{detail.deposits.length}</p></Panel>;
}
export function AgreementPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  return <Panel title={locale === "fr" ? "Contrat" : "Agreement"}><p className="text-sm text-silver">{detail.agreements.length}</p></Panel>;
}
