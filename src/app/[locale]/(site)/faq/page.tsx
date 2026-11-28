import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getFeaturedVehicle } from "@/lib/data/vehicles";
import { getFaq } from "@/lib/data/content";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";
import { Markdown } from "@/lib/markdown";
import { alternates, JsonLd } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/faq">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.faq.title, description: d.faq.description, alternates: alternates(locale, "/faq") };
}

export default async function FaqPage({ params }: PageProps<"/[locale]/faq">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const [d, settings, vehicle] = await Promise.all([getDictionary(locale), getSettings(), getFeaturedVehicle()]);
  const items = await getFaq(settings, vehicle);
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: items.map((i) => ({ "@type": "Question", name: i.question[locale], acceptedAnswer: { "@type": "Answer", text: i.answer[locale].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") } })),
        }}
      />
      <PageHeader eyebrow={d.nav.faq} title={d.faq.title} intro={d.faq.description} />
      <section className="container-luxe max-w-4xl py-16 sm:py-24">
        {items.length === 0 ? (
          <EmptyState title={d.faq.empty} />
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {items.map((item) => (
              <details key={item.id} className="group py-1">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-base text-paper [&::-webkit-details-marker]:hidden">
                  <span>{item.question[locale]}</span>
                  <Plus className="size-4 shrink-0 text-silver transition-transform duration-300 group-open:rotate-45" strokeWidth={1.5} aria-hidden />
                </summary>
                <div className="pb-6 pr-10 text-sm">
                  <Markdown source={item.answer[locale]} />
                </div>
              </details>
            ))}
          </div>
        )}
        <div className="mt-14 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-lg font-light">{d.faq.stillQuestions}</p>
          <ButtonLink href={`/${locale}/contact`} variant="secondary">{d.faq.contactUs}</ButtonLink>
        </div>
      </section>
    </>
  );
}
