"use client";

import { useState, useTransition } from "react";
import { startDepositAuthorization, startRentalCheckout, type CheckoutResult } from "@/lib/actions/payments";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";

function messages(locale: Locale): Record<string, string> {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  return {
    agreement_not_signed: t("Signez d'abord le contrat.", "Sign the agreement first."),
    already_paid: t("Cette location est déjà payée.", "This rental is already paid."),
    payment_window_closed: t("Le délai de paiement est écoulé. Communiquez avec nous.", "The payment window has closed. Please contact us."),
    too_early: t("L'autorisation s'ouvre peu avant la prise en charge.", "The authorization opens shortly before pickup."),
    already_authorized: t("Le dépôt est déjà autorisé.", "The deposit is already authorized."),
    payments_not_configured: t("Le paiement en ligne n'est pas encore activé.", "Online payment is not enabled yet."),
    rate_limited: t("Trop de tentatives. Réessayez dans quelques minutes.", "Too many attempts. Try again in a few minutes."),
    invalid_status: t("Cette étape n'est pas disponible pour le moment.", "This step is not available right now."),
  };
}

function CheckoutButton({ label, locale, action }: { label: string; locale: Locale; action: () => Promise<CheckoutResult> }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-2 space-y-2">
      <Button type="button" size="sm" loading={pending} onClick={() => start(async () => {
        const res = await action();
        if (res.ok) window.location.assign(res.url);
        else setError(messages(locale)[res.error] ?? (locale === "fr" ? "Une erreur est survenue. Réessayez." : "Something went wrong. Please try again."));
      })}>{label}</Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function PayRentalButton({ reservationId, locale, amount }: { reservationId: string; locale: Locale; amount: string }) {
  return (
    <div>
      <p>{locale === "fr" ? `Montant : ${amount}, taxes incluses. Paiement sécurisé par Stripe.` : `Amount: ${amount}, taxes included. Secure payment by Stripe.`}</p>
      <CheckoutButton label={locale === "fr" ? "Payer la location" : "Pay the rental"} locale={locale} action={() => startRentalCheckout(reservationId)} />
    </div>
  );
}

export function AuthorizeDepositButton({ reservationId, locale, amount, opensAt }: { reservationId: string; locale: Locale; amount: string; opensAt: string | null }) {
  if (opensAt) return <p>{locale === "fr" ? `L'autorisation de ${amount} s'ouvrira le ${opensAt}. Nous vous enverrons un rappel.` : `The ${amount} authorization opens on ${opensAt}. We will send you a reminder.`}</p>;
  return (
    <div>
      <p>{locale === "fr" ? `Une préautorisation de ${amount} sera bloquée sur votre carte de crédit. Ce n'est pas un débit.` : `A ${amount} hold will be placed on your credit card. This is not a charge.`}</p>
      <CheckoutButton label={locale === "fr" ? "Autoriser le dépôt" : "Authorize the deposit"} locale={locale} action={() => startDepositAuthorization(reservationId)} />
    </div>
  );
}
