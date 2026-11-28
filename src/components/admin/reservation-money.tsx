import type { Locale } from "@/lib/i18n/config";
import type { ReservationDetail } from "@/lib/data/admin-reservation";
import { Panel } from "./ui";
import { AgreementActions } from "./agreement-actions";
import { Badge } from "@/components/ui/misc";
import { Markdown } from "@/lib/markdown";
import { formatDateTime } from "@/lib/format";

/* Phase 4/5 replace these with full payment, deposit and agreement controls. */
export function PaymentsPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  return <Panel title={locale === "fr" ? "Paiements" : "Payments"}><p className="text-sm text-silver">{detail.payments.length}</p></Panel>;
}
export function DepositPanel({ detail, locale }: { detail: ReservationDetail; locale: Locale }) {
  return <Panel title={locale === "fr" ? "Dépôt" : "Deposit"}><p className="text-sm text-silver">{detail.deposits.length}</p></Panel>;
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
