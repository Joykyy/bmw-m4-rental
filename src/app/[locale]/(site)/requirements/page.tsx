import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getFeaturedVehicle } from "@/lib/data/vehicles";
import { PageHeader } from "@/components/ui/misc";
import { RequirementsList } from "@/components/site/requirements-list";
import { ButtonLink } from "@/components/ui/button";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/requirements">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.requirements.title, description: d.requirements.intro, alternates: alternates(locale, "/requirements") };
}

export default async function RequirementsPage({ params }: PageProps<"/[locale]/requirements">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, settings, vehicle] = await Promise.all([getDictionary(locale), getSettings(), getFeaturedVehicle()]);
  return (
    <>
      <PageHeader eyebrow={d.nav.requirements} title={d.requirements.title} intro={d.requirements.intro} />
      <section className="container-luxe max-w-4xl py-16 sm:py-24">
        <RequirementsList locale={locale} d={d} settings={settings} vehicle={vehicle} />
        <div className="mt-12 flex flex-wrap gap-4">
          <ButtonLink href={`/${locale}/booking`}>{d.nav.bookNow}</ButtonLink>
          <ButtonLink href={`/${locale}/faq`} variant="secondary">{d.nav.faq}</ButtonLink>
        </div>
      </section>
    </>
  );
}
