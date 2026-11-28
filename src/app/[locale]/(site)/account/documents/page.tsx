import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDateTime } from "@/lib/format";
import { docChecklist, requiredDocTypes, type DocType } from "@/lib/verification";
import { docLabels, docStatusLabels, docTone } from "@/lib/doc-labels";
import { Badge, Notice, PageHeader } from "@/components/ui/misc";
import { DocumentUpload } from "@/components/site/document-upload";

export const metadata: Metadata = { robots: { index: false } };

export default async function DocumentsPage({ params, searchParams }: PageProps<"/[locale]/account/documents">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireUser(locale, `/${locale}/account/documents`);
  const t = tr(locale);
  const sp = await searchParams;
  const reservationId = typeof sp.reservation === "string" && /^[0-9a-f-]{36}$/.test(sp.reservation) ? sp.reservation : undefined;
  const sb = (await createSupabaseServer())!;
  const settings = await getAllSettings();
  // RLS: only this customer's own rows. File contents are never sent to the browser here.
  const [{ data: customer }, { data: docs }] = await Promise.all([
    sb.from("customers").select("id, verification_status, verification_notes").maybeSingle(),
    sb.from("renter_documents").select("id, doc_type, status, file_name, created_at, expires_on, rejection_reason").order("created_at", { ascending: false }),
  ]);
  const required = requiredDocTypes(settings);
  const checklist = docChecklist(required, docs ?? []);
  const optional: DocType[] = settings.eligibility.additionalDriversAllowed ? ["additional_driver_licence", "other"] : ["other"];
  const labels = docLabels(locale);
  const statusLabel = docStatusLabels(locale);
  const latest = (type: string) => (docs ?? []).find((d) => d.doc_type === type);

  return (
    <>
      <PageHeader eyebrow={t("Mon compte", "My account")} title={t("Mes documents", "My documents")} intro={t("Téléversez les documents requis pour la vérification. Ils sont conservés dans un stockage privé, consultés seulement par notre équipe, et jamais envoyés par courriel.", "Upload the documents we need for verification. They are kept in private storage, viewed only by our team, and never sent by email.")} />
      <section className="container-luxe grid gap-12 py-14 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-10">
          {customer?.verification_status === "more_info_requested" && (
            <Notice tone="warn">{t("Nous avons besoin de renseignements supplémentaires.", "We need more information.")}{customer.verification_notes ? ` ${customer.verification_notes}` : ""}</Notice>
          )}
          {reservationId && <Link href={`/${locale}/account/reservations/${reservationId}`} className="text-xs uppercase tracking-[0.16em] text-silver hover:text-paper">← {t("Retour à la réservation", "Back to reservation")}</Link>}
          <div>
            <h2 className="mb-5 text-xl font-light">{t("Documents requis", "Required documents")}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {checklist.map((c) => {
                const last = latest(c.type);
                return (
                  <li key={c.type} className="py-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-paper">{labels[c.type]}</span>
                      <Badge tone={docTone(c.status)}>{statusLabel[c.status]}</Badge>
                    </div>
                    {last?.status === "rejected" && last.rejection_reason && <p className="mt-2 text-sm text-danger">{t("Motif : ", "Reason: ")}{last.rejection_reason}</p>}
                    {c.type === "faq27_endorsement" && <p className="mt-2 text-xs text-silver-2">{t("L'avenant F.A.Q. no 27 s'obtient auprès de votre assureur. Demandez-lui s'il s'applique à votre police.", "The Q.E.F. No. 27 endorsement is obtained from your insurer. Ask them whether it applies to your policy.")}</p>}
                    {c.status !== "approved" && <DocumentUpload docType={c.type} reservationId={reservationId} locale={locale} label={labels[c.type]} />}
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h2 className="mb-5 text-xl font-light">{t("Documents facultatifs", "Optional documents")}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {optional.map((type) => (
                <li key={type} className="py-5">
                  <span className="text-paper">{labels[type]}</span>
                  <DocumentUpload docType={type} reservationId={reservationId} locale={locale} label={labels[type]} />
                </li>
              ))}
            </ul>
          </div>
          {(docs ?? []).length > 0 && (
            <div>
              <h2 className="mb-5 text-xl font-light">{t("Historique des envois", "Upload history")}</h2>
              <ul className="space-y-2 text-sm">
                {docs!.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                    <span className="text-paper">{labels[d.doc_type as DocType] ?? d.doc_type}<span className="ml-2 text-xs text-silver-2">{d.file_name}</span></span>
                    <span className="text-xs text-silver">{formatDateTime(d.created_at, locale, "PP p")}</span>
                    <Badge tone={docTone(d.status)}>{statusLabel[d.status]}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <aside className="space-y-4 text-sm text-silver">
          <div className="rounded-sm border border-line p-5">
            <p className="eyebrow mb-3">{t("Formats", "Formats")}</p>
            <p>{t("JPG, PNG, WEBP, HEIC ou PDF, 15 Mo maximum. Photographiez le document en entier, lisible et sans reflet.", "JPG, PNG, WEBP, HEIC or PDF, 15 MB maximum. Photograph the whole document, legible and without glare.")}</p>
          </div>
          <div className="rounded-sm border border-line p-5">
            <p className="eyebrow mb-3">{t("Vos renseignements", "Your information")}</p>
            <p>{t(`Nous utilisons ces documents uniquement pour vérifier votre admissibilité à la location. Ils sont conservés ${settings.compliance.documentRetentionMonths} mois après votre dernière location, puis supprimés.`, `We use these documents only to verify your eligibility to rent. They are kept for ${settings.compliance.documentRetentionMonths} months after your last rental, then deleted.`)}</p>
            <Link href={`/${locale}/privacy`} className="mt-3 inline-block text-paper underline decoration-gold/50 underline-offset-4">{t("Politique de confidentialité", "Privacy policy")}</Link>
          </div>
        </aside>
      </section>
    </>
  );
}
