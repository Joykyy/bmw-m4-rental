import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { Markdown } from "@/lib/markdown";
import { Notice } from "@/components/ui/misc";
import { SignAgreementForm } from "@/components/site/sign-agreement";

export const metadata: Metadata = { robots: { index: false } };

export default async function AgreementPage({ params }: PageProps<"/[locale]/account/reservations/[id]/agreement">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireUser(locale, `/${locale}/account/reservations/${id}/agreement`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = tr(locale);
  const sb = (await createSupabaseServer())!;
  // RLS limits both queries to the signed-in renter's own reservation.
  const [{ data: r }, { data: a }, { data: customer }] = await Promise.all([
    sb.from("reservations").select("id, reference, status").eq("id", id).maybeSingle(),
    sb.from("rental_agreements").select("id, status, rendered_fr, rendered_en, content_hash, template_version, created_at, signatures(signer_role, signer_name, signed_at, language_signed)").eq("reservation_id", id).neq("status", "void").maybeSingle(),
    sb.from("customers").select("full_name").maybeSingle(),
  ]);
  if (!r) notFound();
  const sigs = (a?.signatures ?? []) as { signer_role: string; signer_name: string; signed_at: string; language_signed: string }[];
  const renterSig = sigs.find((s) => s.signer_role === "renter");
  const canSign = a?.status === "sent" && ["pending_payment", "confirmed"].includes(r.status);

  return (
    <section className="container-luxe max-w-4xl pt-32 pb-24">
      <Link href={`/${locale}/account/reservations/${id}`} className="text-xs uppercase tracking-[0.16em] text-silver hover:text-paper">← {t("Retour à la réservation", "Back to reservation")}</Link>
      <p className="eyebrow mt-6 mb-3">{t("Contrat de location", "Rental agreement")} · <span className="font-mono normal-case tracking-normal">{r.reference}</span></p>
      <h1 className="text-4xl font-light">{t("Lisez et signez votre contrat", "Read and sign your agreement")}</h1>
      {!a ? (
        <Notice className="mt-8">{t("Votre contrat sera disponible ici une fois votre demande approuvée.", "Your agreement will be available here once your request is approved.")}</Notice>
      ) : (
        <>
          <p className="mt-4 text-sm text-silver">{t("Version", "Version")} {a.template_version} · {formatDateTime(a.created_at, locale, "PP p")} · {t("empreinte", "fingerprint")} <span className="font-mono">{a.content_hash.slice(0, 16)}</span></p>
          <p className="mt-2 text-sm text-silver">{t("La version française est présentée en premier. La version anglaise suit à titre de traduction.", "The French version is shown first. The English version follows as a translation.")}</p>
          <article lang="fr" className="mt-10 max-h-[70vh] overflow-y-auto rounded-sm border border-line bg-graphite/40 p-6 sm:p-10" tabIndex={0} aria-label="Version française">
            <p className="eyebrow mb-6">Version française</p>
            <Markdown source={a.rendered_fr} />
          </article>
          <article lang="en" className="mt-6 max-h-[70vh] overflow-y-auto rounded-sm border border-line bg-graphite/20 p-6 sm:p-10" tabIndex={0} aria-label="English version">
            <p className="eyebrow mb-6">English version</p>
            <Markdown source={a.rendered_en} />
          </article>
          <div className="mt-10">
            {renterSig ? (
              <Notice tone="ok">{t(`Signé par ${renterSig.signer_name} le ${formatDateTime(renterSig.signed_at, locale, "PPPP p")}.`, `Signed by ${renterSig.signer_name} on ${formatDateTime(renterSig.signed_at, locale, "PPPP p")}.`)}</Notice>
            ) : canSign ? (
              <SignAgreementForm agreementId={a.id} hash={a.content_hash} locale={locale} expectedName={customer?.full_name ?? ""} />
            ) : (
              <Notice>{t("Ce contrat n'est pas disponible pour signature pour le moment.", "This agreement is not available for signature right now.")}</Notice>
            )}
          </div>
        </>
      )}
    </section>
  );
}
