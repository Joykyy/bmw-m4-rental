"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { captureDeposit, refreshFromStripe, refundPayment, releaseDeposit } from "@/lib/actions/admin/payments";
import { parseMoneyToCents } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { ConfirmAction } from "./confirm-action";

const mk = (locale: Locale) => (fr: string, en: string) => (locale === "fr" ? fr : en);

function errors(locale: Locale): Record<string, string> {
  const t = mk(locale);
  return {
    stripe_not_configured: t("Stripe n'est pas configuré.", "Stripe is not configured."),
    reason_required: t("Motif de 10 caractères minimum.", "Reason of at least 10 characters."),
    invalid_amount: t("Montant invalide.", "Invalid amount."),
    exceeds_refundable: t("Le montant dépasse le solde remboursable.", "Amount exceeds the refundable balance."),
    not_refundable: t("Ce paiement n'est pas remboursable.", "This payment is not refundable."),
    duplicate_request: t("Cette demande a déjà été envoyée.", "This request was already sent."),
    stripe_error: t("Stripe a refusé l'opération. Rien n'a été modifié; consultez le journal.", "Stripe declined the operation. Nothing changed; see the log."),
    stripe_not_confirmed: t("Stripe n'a pas confirmé l'opération. Actualisez dans un moment.", "Stripe has not confirmed yet. Refresh in a moment."),
    not_authorized: t("Aucune préautorisation active.", "No active authorization."),
    authorization_expired: t("La préautorisation a expiré : aucun prélèvement possible.", "The authorization has expired: capture is no longer possible."),
    exceeds_authorized: t("Le montant dépasse la préautorisation.", "Amount exceeds the authorization."),
    incident_not_ready: t("L'incident doit être approuvé pour facturation, avec base confirmée et locataire avisé.", "The incident must be approved for charge, with its basis confirmed and the renter notified."),
    exceeds_incident: t("Le montant dépasse les frais proposés à l'incident.", "Amount exceeds the incident's proposed charge."),
    confirmation_mismatch: t("Le texte de confirmation ne correspond pas.", "Confirmation text does not match."),
    already_captured: t("Un prélèvement a déjà été fait sur cette préautorisation.", "This hold was already captured."),
  };
}

export function RefreshStripeButton({ kind, id, locale }: { kind: "payment" | "deposit"; id: string; locale: Locale }) {
  const t = mk(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button type="button" size="sm" variant="ghost" loading={pending} onClick={() => start(async () => { await refreshFromStripe(kind, id); router.refresh(); })}>{t("Actualiser depuis Stripe", "Refresh from Stripe")}</Button>;
}

export function RefundButton({ paymentId, maxCents, locale, maxLabel }: { paymentId: string; maxCents: number; locale: Locale; maxLabel: string }) {
  const t = mk(locale);
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const [ack, setAck] = useState(false);
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const cents = parseMoneyToCents(amount);
  const valid = cents != null && cents > 0 && cents <= maxCents && why.trim().length >= 10 && ack;
  return (
    <>
      <Button type="button" size="sm" variant="secondary" disabled={maxCents <= 0} onClick={() => { setKey(crypto.randomUUID()); setMsg(null); ref.current?.showModal(); }}>{t("Rembourser", "Refund")}</Button>
      <dialog ref={ref} className="m-auto w-[min(32rem,92vw)] rounded-sm border border-line bg-graphite p-0 text-paper backdrop:bg-ink/80" aria-labelledby={`rf-${paymentId}`}>
        <div className="space-y-5 p-6">
          <h2 id={`rf-${paymentId}`} className="text-lg font-light">{t("Rembourser un paiement", "Refund a payment")}</h2>
          <p className="text-sm text-silver">{t(`Remboursable : ${maxLabel}. Le remboursement retourne sur la carte d'origine et ne peut pas être annulé.`, `Refundable: ${maxLabel}. The refund goes to the original card and cannot be undone.`)}</p>
          <Field label={t("Montant ($)", "Amount ($)")} htmlFor={`rf-amt-${paymentId}`}><Input id={`rf-amt-${paymentId}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label={t("Motif (communiqué au locataire)", "Reason (shared with the renter)")} htmlFor={`rf-why-${paymentId}`}><Textarea id={`rf-why-${paymentId}`} rows={3} value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
          <Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} label={t(`Je confirme le remboursement de ${cents ? (cents / 100).toFixed(2) : "0.00"} $.`, `I confirm the refund of $${cents ? (cents / 100).toFixed(2) : "0.00"}.`)} />
          {msg && <Notice tone={msg.ok ? "ok" : "danger"}>{msg.text}</Notice>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>{t("Fermer", "Close")}</Button>
            <Button type="button" variant="danger" disabled={!valid} loading={pending} onClick={() => start(async () => {
              const res = await refundPayment(paymentId, cents!, why, key);
              if (res.ok) {
                setMsg({ ok: true, text: res.data?.status === "succeeded" ? t("Stripe a confirmé le remboursement.", "Stripe confirmed the refund.") : t("Remboursement envoyé à Stripe, en attente de confirmation.", "Refund sent to Stripe, awaiting confirmation.") });
                router.refresh();
              } else setMsg({ ok: false, text: errors(locale)[res.error] ?? res.error });
            })}>{t("Rembourser", "Refund")}</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

export function ReleaseDepositButton({ depositId, locale, warning }: { depositId: string; locale: Locale; warning?: string }) {
  const t = mk(locale);
  return (
    <ConfirmAction
      label={t("Libérer le dépôt", "Release deposit")}
      title={t("Libérer la préautorisation?", "Release the authorization?")}
      description={<>{t("La préautorisation sera annulée chez Stripe. Après cela, aucun prélèvement ne sera possible sur ce dépôt.", "The authorization is cancelled at Stripe. After that, nothing can be captured from this deposit.")}{warning && <span className="mt-2 block text-warn">{warning}</span>}</>}
      reasonLabel={t("Motif", "Reason")}
      reasonMin={10}
      acknowledge={t("Je comprends que cette action est définitive.", "I understand this is final.")}
      confirmLabel={t("Libérer", "Release")}
      cancelLabel={t("Annuler", "Cancel")}
      errorMessages={errors(locale)}
      action={(why) => releaseDeposit(depositId, why)}
    />
  );
}

export function CaptureDepositButton({ depositId, locale, incidents, authorizedCents }: { depositId: string; locale: Locale; incidents: { id: string; label: string; remainingCents: number }[]; authorizedCents: number }) {
  const t = mk(locale);
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [incidentId, setIncidentId] = useState(incidents[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [confirm, setConfirm] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cents = parseMoneyToCents(amount);
  const inc = incidents.find((i) => i.id === incidentId);
  const max = Math.min(authorizedCents, inc?.remainingCents ?? 0);
  const expected = cents ? `CAPTURE ${(cents / 100).toFixed(2)}` : "";
  const valid = Boolean(inc) && cents != null && cents > 0 && cents <= max && confirm.trim().toUpperCase() === expected;
  return (
    <>
      <Button type="button" size="sm" variant="danger" disabled={incidents.length === 0} title={incidents.length === 0 ? t("Exige un incident approuvé pour facturation", "Requires an incident approved for charge") : undefined} onClick={() => { setKey(crypto.randomUUID()); setError(null); ref.current?.showModal(); }}>{t("Prélever sur le dépôt", "Capture from deposit")}</Button>
      <dialog ref={ref} className="m-auto w-[min(34rem,92vw)] rounded-sm border border-line bg-graphite p-0 text-paper backdrop:bg-ink/80" aria-labelledby={`cap-${depositId}`}>
        <div className="space-y-5 p-6">
          <h2 id={`cap-${depositId}`} className="text-lg font-light">{t("Prélever sur le dépôt", "Capture from the deposit")}</h2>
          <Notice tone="warn">{t("Un seul prélèvement est possible par préautorisation; le reste est libéré automatiquement par Stripe. Ne prélevez que des frais documentés, prévus au contrat et communiqués au locataire.", "Only one capture is possible per hold; Stripe releases the rest automatically. Capture only documented charges that the agreement provides for and that were communicated to the renter.")}</Notice>
          <Field label={t("Incident", "Incident")} htmlFor={`cap-inc-${depositId}`}>
            <Select id={`cap-inc-${depositId}`} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              {incidents.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
            </Select>
          </Field>
          <Field label={t(`Montant ($), maximum ${(max / 100).toFixed(2)}`, `Amount ($), maximum ${(max / 100).toFixed(2)}`)} htmlFor={`cap-amt-${depositId}`}><Input id={`cap-amt-${depositId}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label={t(`Tapez « ${expected || "CAPTURE 0.00"} » pour confirmer`, `Type "${expected || "CAPTURE 0.00"}" to confirm`)} htmlFor={`cap-conf-${depositId}`}><Input id={`cap-conf-${depositId}`} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></Field>
          {error && <Notice tone="danger">{errors(locale)[error] ?? error}</Notice>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>{t("Annuler", "Cancel")}</Button>
            <Button type="button" variant="danger" disabled={!valid} loading={pending} onClick={() => start(async () => {
              const res = await captureDeposit(depositId, { incidentId, amountCents: cents!, confirmation: confirm, idempotencyKey: key });
              if (res.ok) { ref.current?.close(); router.refresh(); } else setError(res.error);
            })}>{t("Prélever", "Capture")}</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
