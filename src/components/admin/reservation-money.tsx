import type { Locale } from "@/lib/i18n/config";
import type { ReservationDetail } from "@/lib/data/admin-reservation";
import { Panel } from "./ui";
import { AgreementActions } from "./agreement-actions";
import { Badge } from "@/components/ui/misc";
import { Markdown } from "@/lib/markdown";
import { formatDateTime, formatMoney } from "@/lib/format";
import { integrations } from "@/lib/env";
import { getAllSettings } from "@/lib/data/admin-settings";
import { Notice } from "@/components/ui/misc";
import { CaptureDepositButton, RefreshStripeButton, RefundButton, ReleaseDepositButton } from "./money-actions";

type Payment = { id: string; kind: string; amount_cents: number; amount_refunded_cents: number; status: string; receipt_url: string | null; paid_at: string | null; created_at: string; stripe_payment_intent_id: string | null; failure_message: string | null };
type Refund = { id: string; payment_id: string; amount_cents: number; reason: string; status: string; failure_reason: string | null; created_at: string };
type Deposit = { id: string; status: string; amount_requested_cents: number; amount_authorized_cents: number; amount_captured_cents: number; capture_before: string | null; extended_authorization: boolean | null; authorized_at: string | null; released_at: string | null; failure_message: string | null; created_at: string; stripe_payment_intent_id: string | null };

const payTone = (s: string) => (s === "succeeded" ? "ok" : s === "failed" ? "danger" : s.includes("refunded") ? "warn" : "neutral") as "ok" | "danger" | "warn" | "neutral";

export function PaymentsPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const payments = detail.payments as Payment[];
  const refunds = detail.refunds as Refund[];
  const statusLabel: Record<string, string> = { pending: t("En attente", "Pending"), succeeded: t("Payé (confirmé par Stripe)", "Paid (confirmed by Stripe)"), failed: t("Échoué", "Failed"), cancelled: t("Abandonné", "Abandoned"), partially_refunded: t("Remboursé en partie", "Partially refunded"), refunded: t("Remboursé", "Refunded") };
  const refundLabel: Record<string, string> = { pending: t("En attente de Stripe", "Awaiting Stripe"), requires_action: t("Action requise", "Action required"), succeeded: t("Confirmé par Stripe", "Confirmed by Stripe"), failed: t("Échoué", "Failed"), canceled: t("Annulé", "Cancelled") };
  return (
    <Panel title={t("Paiements", "Payments")}>
      {!integrations.stripe && <Notice tone="warn" className="mb-4">{t("Stripe n'est pas connecté : aucun paiement en ligne possible.", "Stripe is not connected: online payments are unavailable.")}</Notice>}
      {payments.length === 0 ? <p className="text-sm text-silver-2">{t("Aucun paiement.", "No payments.")}</p> : (
        <ul className="divide-y divide-line">
          {payments.map((p) => {
            const pending = refunds.filter((r) => r.payment_id === p.id && ["pending", "requires_action"].includes(r.status)).reduce((s, r) => s + r.amount_cents, 0);
            const refundable = Math.max(0, p.amount_cents - p.amount_refunded_cents - pending);
            return (
              <li key={p.id} className="space-y-2 py-3 text-sm first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-paper">{formatMoney(p.amount_cents, locale, { decimals: true })} <span className="text-xs text-silver">· {p.kind} · {formatDateTime(p.paid_at ?? p.created_at, locale, "PP p")}</span></span>
                  <Badge tone={payTone(p.status)}>{statusLabel[p.status] ?? p.status}</Badge>
                </div>
                {p.amount_refunded_cents > 0 && <p className="text-xs text-silver">{t("Remboursé (confirmé) : ", "Refunded (confirmed): ")}{formatMoney(p.amount_refunded_cents, locale, { decimals: true })}</p>}
                {p.failure_message && <p className="text-xs text-danger">{p.failure_message}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {p.receipt_url && <a href={p.receipt_url} target="_blank" rel="noopener noreferrer" className="text-xs text-paper underline underline-offset-4">{t("Reçu Stripe", "Stripe receipt")}</a>}
                  {p.stripe_payment_intent_id && <span className="font-mono text-[11px] text-silver-2">{p.stripe_payment_intent_id}</span>}
                  {integrations.stripe && <RefreshStripeButton kind="payment" id={p.id} locale={locale} />}
                  {integrations.stripe && ["succeeded", "partially_refunded"].includes(p.status) && <RefundButton paymentId={p.id} maxCents={refundable} locale={locale} maxLabel={formatMoney(refundable, locale, { decimals: true })} />}
                </div>
                {refunds.filter((r) => r.payment_id === p.id).map((r) => (
                  <p key={r.id} className="border-l border-line pl-3 text-xs text-silver">
                    {t("Remboursement", "Refund")} {formatMoney(r.amount_cents, locale, { decimals: true })} · {formatDateTime(r.created_at, locale, "PP p")} · <span className={r.status === "succeeded" ? "text-ok" : r.status === "failed" ? "text-danger" : "text-warn"}>{refundLabel[r.status] ?? r.status}</span> · {r.reason}{r.failure_reason ? ` · ${r.failure_reason}` : ""}
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export async function DepositPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const settings = await getAllSettings();
  const deposits = detail.deposits as Deposit[];
  const current = [...deposits].reverse().find((d) => d.status !== "authorization_failed") ?? deposits.at(-1);
  const needUntil = new Date(detail.r.return_at).getTime() + settings.booking.inspectionBufferHours * 3600_000;
  const incidents = (detail.incidents as { id: string; reference: string; type: string; status: string; proposed_charge_cents: number | null; charged_cents: number; basis_confirmed_at: string | null; renter_notified_at: string | null }[])
    .filter((i) => i.status === "approved_for_charge" && i.basis_confirmed_at && i.renter_notified_at && (i.proposed_charge_cents ?? 0) > i.charged_cents)
    .map((i) => ({ id: i.id, label: `${i.reference} · ${i.type} · ${formatMoney((i.proposed_charge_cents ?? 0) - i.charged_cents, locale, { decimals: true })}`, remainingCents: (i.proposed_charge_cents ?? 0) - i.charged_cents }));
  const openIncidents = (detail.incidents as { status: string }[]).filter((i) => !["resolved", "charge_successful"].includes(i.status)).length;
  const dl = (s: string) => ({ none: t("Non placé", "Not placed"), not_required: t("Non requis", "Not required"), pending_authorization: t("En attente d'autorisation", "Awaiting authorization"), authorized: t("Autorisé (confirmé par Stripe)", "Authorized (confirmed by Stripe)"), authorization_failed: t("Autorisation échouée", "Authorization failed"), partially_captured: t("Prélevé en partie, reste libéré", "Partially captured, rest released"), fully_captured: t("Prélevé en totalité", "Fully captured"), released: t("Libéré", "Released"), expired: t("Expiré", "Expired"), under_review: t("En examen", "Under review") })[s] ?? s;
  return (
    <Panel title={t("Dépôt de garantie", "Security deposit")}>
      {!current ? (
        <p className="text-sm text-silver-2">{t(`Aucune préautorisation. Le locataire peut l'autoriser à partir de ${settings.booking.depositHoldWindowHours} h avant la prise en charge.`, `No authorization yet. The renter can authorize it from ${settings.booking.depositHoldWindowHours} h before pickup.`)}</p>
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-paper">{formatMoney(current.amount_authorized_cents || current.amount_requested_cents, locale)}{current.amount_captured_cents > 0 && <span className="text-xs text-silver"> · {t("prélevé", "captured")} {formatMoney(current.amount_captured_cents, locale, { decimals: true })}</span>}</span>
            <Badge tone={current.status === "authorized" ? "ok" : current.status.includes("failed") || current.status === "expired" ? "danger" : "neutral"}>{dl(current.status)}</Badge>
          </div>
          {current.capture_before && (
            <p className={new Date(current.capture_before).getTime() < needUntil ? "text-xs text-danger" : "text-xs text-silver"}>
              {t("Prélèvement possible jusqu'au ", "Capturable until ")}{formatDateTime(current.capture_before, locale, "PPPP p")}
              {current.extended_authorization ? t(" (autorisation prolongée)", " (extended authorization)") : t(" (autorisation standard)", " (standard authorization)")}
              {new Date(current.capture_before).getTime() < needUntil && t(" : expire avant la fin du retour et de l'inspection.", ": expires before return and inspection are complete.")}
            </p>
          )}
          {current.failure_message && <p className="text-xs text-danger">{current.failure_message}</p>}
          {current.stripe_payment_intent_id && <p className="font-mono text-[11px] text-silver-2">{current.stripe_payment_intent_id}</p>}
          {integrations.stripe && (
            <div className="flex flex-wrap gap-2">
              <RefreshStripeButton kind="deposit" id={current.id} locale={locale} />
              {current.status === "authorized" && <ReleaseDepositButton depositId={current.id} locale={locale} warning={openIncidents > 0 ? t(`${openIncidents} incident(s) encore ouvert(s).`, `${openIncidents} incident(s) still open.`) : undefined} />}
              {current.status === "authorized" && <CaptureDepositButton depositId={current.id} locale={locale} incidents={incidents} authorizedCents={current.amount_authorized_cents} />}
            </div>
          )}
        </div>
      )}
      {deposits.length > 1 && <p className="mt-4 text-xs text-silver-2">{t(`${deposits.length} tentatives au total.`, `${deposits.length} attempts in total.`)}</p>}
    </Panel>
  );
}

export function AgreementPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  type Sig = { id: string; signer_role: string; signer_name: string; signed_at: string; ip_address: string | null; user_agent: string | null; language_signed: string; content_hash: string };
  const all = detail.agreements as (Record<string, unknown> & { id: string; status: string; template_version: number; content_hash: string; created_at: string; legal_reviewed_template: boolean; rendered_fr: string; rendered_en: string; signatures: Sig[] })[];
  const live = all.find((a) => a.status !== "void") ?? null;
  const voided = all.filter((a) => a.status === "void");
  const statusLabel: Record<string, string> = { draft: t("Brouillon", "Draft"), sent: t("En attente de signature", "Awaiting signature"), signed: t("Signé", "Signed"), void: t("Annulé", "Void") };
  const canGenerate = ["pending_approval", "pending_payment", "confirmed"].includes(detail.r.status);
  return (
    <Panel title={t("Contrat de location", "Rental agreement")}>
      {!live ? <p className="mb-4 text-sm text-silver-2">{t("Aucun contrat actif.", "No live agreement.")}</p> : (
        <div className="mb-4 space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={live.status === "signed" ? "ok" : "warn"}>{statusLabel[live.status]}</Badge>
            <span className="text-xs text-silver">v{live.template_version} · {formatDateTime(live.created_at, locale, "PP p")} · <span className="font-mono">{live.content_hash.slice(0, 16)}</span></span>
            {!live.legal_reviewed_template && <Badge tone="danger">{t("Modèle non révisé par un juriste", "Template not legally reviewed")}</Badge>}
          </div>
          {live.signatures.length > 0 && (
            <ul className="space-y-1.5 text-xs text-silver">
              {live.signatures.map((s) => (
                <li key={s.id}><span className="text-paper">{s.signer_role === "renter" ? t("Locataire", "Renter") : t("Personnel", "Staff")} : {s.signer_name}</span> · {formatDateTime(s.signed_at, locale, "PP p")} · {s.language_signed.toUpperCase()} · IP {s.ip_address ?? "—"}{s.content_hash !== live.content_hash && <span className="text-danger"> · {t("empreinte différente", "hash mismatch")}</span>}<span className="block truncate text-silver-2" title={s.user_agent ?? ""}>{s.user_agent}</span></li>
              ))}
            </ul>
          )}
          <details>
            <summary className="cursor-pointer text-xs text-silver-2">{t("Voir le texte", "View text")}</summary>
            <div className="mt-3 max-h-96 space-y-6 overflow-y-auto rounded-sm border border-line p-4">
              <Markdown source={live.rendered_fr} />
              <hr className="border-line" />
              <Markdown source={live.rendered_en} />
            </div>
          </details>
        </div>
      )}
      <AgreementActions reservationId={detail.r.id} agreement={live ? { id: live.id, status: live.status } : null} locale={locale} canGenerate={canGenerate} hasStaffSig={Boolean(live?.signatures.some((s) => s.signer_role === "staff"))} />
      {voided.length > 0 && <p className="mt-4 text-xs text-silver-2">{t(`${voided.length} version(s) annulée(s) conservée(s).`, `${voided.length} voided version(s) kept.`)}</p>}
    </Panel>
  );
}
