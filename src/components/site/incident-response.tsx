"use client";

import { useActionState, useState, useTransition } from "react";
import { respondToIncident, startIncidentCheckout, type RespondState } from "@/lib/actions/incidents";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

export function IncidentResponseForm({ incidentId, locale, hasCharge }: { incidentId: string; locale: Locale; hasCharge: boolean }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const [state, action, pending] = useActionState<RespondState, FormData>(respondToIncident, null);
  if (state?.ok) return <Notice tone="ok">{t("Merci. Votre réponse a été transmise à notre équipe.", "Thank you. Your response was sent to our team.")}</Notice>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="incident_id" value={incidentId} />
      <Field label={t("Votre réponse", "Your response")} htmlFor="inc-resp" hint={t("Expliquez votre point de vue. Vous pouvez demander à voir les preuves.", "Explain your view. You may ask to see the evidence.")}><Textarea id="inc-resp" name="response" required minLength={5} /></Field>
      {hasCharge && <Checkbox name="accept" label={t("J'accepte les frais proposés.", "I accept the proposed charge.")} />}
      {state && !state.ok && <Notice tone="danger">{state.error === "rate_limited" ? t("Trop d'envois. Réessayez plus tard.", "Too many submissions. Try again later.") : t("Vérifiez votre réponse.", "Check your response.")}</Notice>}
      <Button type="submit" loading={pending}>{t("Envoyer", "Send")}</Button>
    </form>
  );
}

export function PayIncidentButton({ incidentId, locale, amount }: { incidentId: string; locale: Locale; amount: string }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div className="space-y-2">
      <Button type="button" loading={pending} onClick={() => start(async () => { const r = await startIncidentCheckout(incidentId); if (r.ok) window.location.assign(r.url); else setError(true); })}>{t(`Payer ${amount}`, `Pay ${amount}`)}</Button>
      {error && <p role="alert" className="text-xs text-danger">{t("Le paiement n'est pas disponible pour le moment.", "Payment is not available right now.")}</p>}
    </div>
  );
}
