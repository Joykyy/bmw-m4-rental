import Link from "next/link";
import { Check, Circle } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import type { ReservationStatus } from "@/lib/types";
import { cn } from "@/lib/cn";

type Step = { key: string; label: string; done: boolean; body: React.ReactNode };

/** What the renter still has to do after approval: sign, pay the rental, then the deposit hold before pickup. */
export function CustomerReservationSteps({ reservationId, status, locale, rentalPaid, agreement, deposit, actions }: {
  reservationId: string;
  status: ReservationStatus;
  locale: Locale;
  rentalPaid: boolean;
  agreement: { id: string; status: string } | null;
  deposit: { status: string } | null;
  /** Payment and deposit buttons (rendered by the page once Stripe is configured). */
  actions?: { pay?: React.ReactNode; deposit?: React.ReactNode };
}) {
  if (!["pending_payment", "confirmed", "active"].includes(status)) return null;
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const signed = agreement?.status === "signed";
  const depositHeld = deposit && ["authorized", "partially_captured", "fully_captured", "released"].includes(deposit.status);
  const steps: Step[] = [
    {
      key: "agreement",
      label: t("Signer le contrat", "Sign the agreement"),
      done: signed,
      body: signed ? t("Signé.", "Signed.") : agreement ? (
        <Link href={`/${locale}/account/reservations/${reservationId}/agreement`} className="text-paper underline decoration-gold/50 underline-offset-4">{t("Lire et signer", "Read and sign")}</Link>
      ) : t("Votre contrat est en préparation.", "Your agreement is being prepared."),
    },
    {
      key: "pay",
      label: t("Payer la location", "Pay the rental"),
      done: rentalPaid,
      body: rentalPaid ? t("Paiement confirmé par Stripe.", "Payment confirmed by Stripe.") : !signed ? t("Disponible après la signature du contrat.", "Available once the agreement is signed.") : actions?.pay ?? t("Le paiement en ligne n'est pas encore activé. Nous vous contacterons.", "Online payment is not enabled yet. We will contact you."),
    },
    {
      key: "deposit",
      label: t("Autoriser le dépôt de garantie", "Authorize the security deposit"),
      done: Boolean(depositHeld),
      body: depositHeld ? t("Autorisation en place (ce n'est pas un prélèvement).", "Hold in place (this is not a charge).") : !rentalPaid ? t("Après le paiement de la location, peu avant la prise en charge.", "After the rental payment, shortly before pickup.") : actions?.deposit ?? t("Nous vous inviterons à autoriser le dépôt peu avant la prise en charge.", "We will invite you to authorize the deposit shortly before pickup."),
    },
  ];
  return (
    <div>
      <h2 className="mb-5 text-xl font-light">{t("Étapes à compléter", "Steps to complete")}</h2>
      <ol className="space-y-4">
        {steps.map((s, i) => (
          <li key={s.key} className={cn("flex gap-4 rounded-sm border p-4", s.done ? "border-ok/30" : "border-line")}>
            <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs", s.done ? "border-ok text-ok" : "border-line text-silver")}>
              {s.done ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-2 fill-current" aria-hidden />}
              <span className="sr-only">{s.done ? t("Fait", "Done") : t("À faire", "To do")}</span>
            </span>
            <div className="text-sm">
              <p className="text-paper">{i + 1}. {s.label}</p>
              <div className="mt-1 text-silver">{s.body}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
