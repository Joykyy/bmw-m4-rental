import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getContentPage } from "@/lib/data/content";
import { ContentPageView } from "@/components/site/content-page";
import { alternates } from "@/lib/seo";

const glossary: Record<Locale, { term: string; body: string }[]> = {
  en: [
    { term: "Rental payment", body: "The price of the rental plus taxes. Charged to your card after approval and confirmed by Stripe." },
    { term: "Security deposit", body: "An amount held as security for the rental. It is not a payment for the rental." },
    { term: "Authorization hold", body: "How the deposit is taken: your bank reserves the amount on your card without charging it. A hold expires on its own after a period set by the card network." },
    { term: "Captured payment", body: "Money actually taken from a hold, only for a documented charge permitted by your rental agreement. The rest of the hold is released at the same time." },
    { term: "Release", body: "Cancelling a hold so the reserved amount becomes available again. Nothing was charged, so nothing is refunded." },
    { term: "Refund", body: "Returning money that was actually charged, in full or in part, to the original card." },
  ],
  fr: [
    { term: "Paiement de la location", body: "Le prix de la location plus les taxes. Débité de votre carte après l'approbation et confirmé par Stripe." },
    { term: "Dépôt de garantie", body: "Un montant retenu en garantie pour la location. Ce n'est pas un paiement de la location." },
    { term: "Préautorisation", body: "La façon dont le dépôt est pris : votre banque réserve le montant sur votre carte sans le débiter. Une préautorisation expire d'elle-même après un délai fixé par le réseau de cartes." },
    { term: "Paiement prélevé", body: "Un montant réellement prélevé sur la préautorisation, uniquement pour des frais documentés permis par votre contrat. Le reste est libéré en même temps." },
    { term: "Libération", body: "L'annulation d'une préautorisation, qui rend le montant réservé de nouveau disponible. Rien n'ayant été débité, rien n'est remboursé." },
    { term: "Remboursement", body: "La remise d'un montant réellement débité, en totalité ou en partie, sur la carte d'origine." },
  ],
};

export async function generateMetadata({ params }: PageProps<"/[locale]/policies">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.policies.title, description: d.policies.description, alternates: alternates(locale, "/policies") };
}

export default async function PoliciesPage({ params }: PageProps<"/[locale]/policies">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const [d, settings] = await Promise.all([getDictionary(locale), getSettings()]);
  const page = await getContentPage("policies", settings);
  return (
    <ContentPageView page={page} locale={locale} d={d} title={d.policies.title} intro={d.policies.description} draftNotice={d.policies.draftNotice}>
      <div className="mb-14 rounded-sm border border-line bg-graphite/50 p-6 sm:p-8">
        <h2 className="mb-6 text-xl font-light">{d.policies.glossaryTitle}</h2>
        <dl className="grid gap-6 sm:grid-cols-2">
          {glossary[locale].map((g) => (
            <div key={g.term}>
              <dt className="text-sm text-paper">{g.term}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-silver">{g.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ContentPageView>
  );
}
