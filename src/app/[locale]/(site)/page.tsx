import type { Metadata } from "next";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getFeaturedVehicle } from "@/lib/data/vehicles";
import { getTestimonials } from "@/lib/data/content";
import { searchProps } from "@/lib/booking-ui";
import { AvailabilitySearch } from "@/components/booking/availability-search";
import { ClosingCta, FeaturedVehicle, Hero, HowItWorks, SearchPanel, Testimonials, WhyChooseUs } from "@/components/site/home-sections";
import { JsonLd, localBusinessJsonLd } from "@/lib/seo";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  return { alternates: { canonical: `/${locale}`, languages: { "fr-CA": "/fr", "en-CA": "/en" } } };
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const [d, settings, vehicle, testimonials] = await Promise.all([getDictionary(locale), getSettings(), getFeaturedVehicle(), getTestimonials(locale)]);
  const heroImage = settings.business.heroImageUrl || vehicle?.images[0]?.url;

  return (
    <>
      <JsonLd data={localBusinessJsonLd(settings, vehicle, locale)} />
      <Hero locale={locale} d={d} imageUrl={heroImage} />
      {vehicle && (
        <SearchPanel title={d.search.title}>
          <AvailabilitySearch locale={locale} vehicleSlug={vehicle.slug} {...searchProps(d, settings, vehicle.minDays)} />
        </SearchPanel>
      )}
      {vehicle && <FeaturedVehicle locale={locale} d={d} vehicle={vehicle} settings={settings} />}
      <WhyChooseUs d={d} />
      <HowItWorks d={d} />
      <Testimonials d={d} items={testimonials} locale={locale} />
      <ClosingCta locale={locale} d={d} />
    </>
  );
}
