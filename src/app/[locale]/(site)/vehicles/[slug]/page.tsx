import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { hasLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { t } from "@/lib/i18n/interpolate";
import { getVehicleBySlug } from "@/lib/data/vehicles";
import { getSettings } from "@/lib/data/settings";
import { formatMoney } from "@/lib/format";
import { searchProps } from "@/lib/booking-ui";
import { Gallery } from "@/components/site/gallery";
import { VehicleVisual } from "@/components/site/vehicle-visual";
import { AvailabilitySearch } from "@/components/booking/availability-search";
import { RequirementsList } from "@/components/site/requirements-list";
import { ButtonLink } from "@/components/ui/button";
import { Badge, DefinitionList } from "@/components/ui/misc";
import { Markdown } from "@/lib/markdown";
import { alternates, JsonLd } from "@/lib/seo";
import { env } from "@/lib/env";

export async function generateMetadata({ params }: PageProps<"/[locale]/vehicles/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(locale)) return {};
  const v = await getVehicleBySlug(slug);
  if (!v) return {};
  const name = `${v.make} ${v.model} ${v.trim}`.trim();
  const title = locale === "fr" ? `Location ${name} à Montréal` : `${name} rental in Montreal`;
  const description =
    locale === "fr"
      ? `Louez la ${name} à Montréal à partir de ${formatMoney(v.dailyRateCents, "fr")} par jour. Détail des prix, exigences et réservation en ligne.`
      : `Rent the ${name} in Montreal from ${formatMoney(v.dailyRateCents, "en")} per day. Pricing, requirements and online reservations.`;
  return { title, description, alternates: alternates(locale, `/vehicles/${slug}`), openGraph: { title, description, images: v.images[0] ? [{ url: v.images[0].url }] : undefined } };
}

export default async function VehiclePage({ params }: PageProps<"/[locale]/vehicles/[slug]">) {
  const { locale: l, slug } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const [d, v, settings] = await Promise.all([getDictionary(locale), getVehicleBySlug(slug), getSettings()]);
  if (!v) notFound();

  const name = `${v.make} ${v.model} ${v.trim}`.trim();
  const ns = d.vehicle.notSet;
  const m = (c: number | null) => (c ? formatMoney(c, locale) : ns);
  const info = [
    { term: d.vehicle.make, value: v.make },
    { term: d.vehicle.model, value: v.model },
    { term: d.vehicle.year, value: v.year ?? d.featured.toBeConfirmed },
    { term: d.vehicle.trim, value: v.trim || d.featured.toBeConfirmed },
    { term: d.vehicle.transmission, value: pick(locale, v.transmission.fr, v.transmission.en) || d.featured.toBeConfirmed },
    { term: d.vehicle.seats, value: v.seats ?? d.featured.toBeConfirmed },
    { term: d.vehicle.fuel, value: pick(locale, v.fuelType.fr, v.fuelType.en) || d.featured.toBeConfirmed },
    { term: d.vehicle.mileage, value: v.mileageAllowanceKmPerDay ? t(d.featured.kmPerDay, { km: v.mileageAllowanceKmPerDay }) : d.featured.toBeConfirmed },
    { term: d.vehicle.availability, value: <Badge tone={v.status === "available" ? "ok" : "neutral"}>{d.vehicle.status[v.status]}</Badge> },
  ];
  const pricing = [
    { term: d.vehicle.daily, value: m(v.dailyRateCents) },
    { term: d.vehicle.weekly, value: m(v.weeklyRateCents) },
    { term: d.vehicle.monthly, value: m(v.monthlyRateCents) },
    { term: d.vehicle.minimum, value: `${Math.max(v.minDays, settings.booking.minDays)} ${d.vehicle.days}` },
    { term: d.vehicle.deposit, value: formatMoney(v.depositCents, locale) },
  ];
  const images = v.images.map((i) => ({ id: i.id, url: i.url, alt: pick(locale, i.alt.fr, i.alt.en) || name }));
  const description = pick(locale, v.description.fr, v.description.en);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name,
          brand: { "@type": "Brand", name: v.make },
          ...(images[0] && { image: images.map((i) => i.url) }),
          offers: { "@type": "Offer", priceCurrency: "CAD", price: v.dailyRateCents / 100, availability: v.status === "available" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${env.siteUrl}/${locale}/vehicles/${v.slug}` },
        }}
      />
      <section className="pt-28 sm:pt-32">
        <div className="container-luxe">
          <p className="eyebrow mb-4">{d.nav.vehicle}</p>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-5xl font-light sm:text-6xl lg:text-7xl">{name}</h1>
              <p className="mt-4 max-w-xl text-lg text-silver">{pick(locale, v.headline.fr, v.headline.en)}</p>
            </div>
            <div className="lg:text-right">
              <p className="font-display text-4xl font-light">{formatMoney(v.dailyRateCents, locale)} <span className="text-base text-silver">CAD {d.featured.perDay}</span></p>
              <p className="mt-1 text-sm text-silver">{d.vehicle.deposit}: {formatMoney(v.depositCents, locale)}</p>
            </div>
          </div>
          <div className="mt-10" aria-label={d.vehicle.gallery}>
            {images.length > 0 ? (
              <Gallery images={images} labels={{ openImage: d.vehicle.openImage, prev: d.vehicle.prev, next: d.vehicle.next, close: d.vehicle.closeGallery }} />
            ) : (
              <div className="relative">
                <VehicleVisual alt={name} label={v.model} className="aspect-[16/8] rounded-sm" />
                <p className="absolute bottom-4 left-4 text-xs text-silver-2">{d.vehicle.noPhotos}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container-luxe grid gap-16 py-20 lg:grid-cols-[1.4fr_1fr] lg:gap-24">
        <div className="space-y-16">
          {description && <Markdown source={description} />}
          <div>
            <h2 className="mb-6 text-2xl font-light">{d.vehicle.information}</h2>
            <DefinitionList items={info} />
          </div>
          {v.specs.length > 0 && (
            <div>
              <h2 className="mb-6 text-2xl font-light">{d.vehicle.specifications}</h2>
              <DefinitionList items={v.specs.map((s) => ({ term: pick(locale, s.label.fr, s.label.en), value: pick(locale, s.value.fr, s.value.en) }))} />
            </div>
          )}
          {v.features.length > 0 && (
            <div>
              <h2 className="mb-6 text-2xl font-light">{d.vehicle.features}</h2>
              <ul className="grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2">
                {v.features.map((f, i) => (
                  <li key={i} className="flex items-center gap-3 bg-ink px-5 py-4 text-sm text-paper">
                    <Check className="size-4 shrink-0 text-gold" strokeWidth={1.5} aria-hidden />
                    {pick(locale, f.fr, f.en)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h2 className="mb-6 text-2xl font-light">{d.vehicle.requirements}</h2>
            <RequirementsList locale={locale} d={d} settings={settings} vehicle={v} />
          </div>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-sm border border-line bg-graphite/60 p-6 sm:p-8">
            <h2 className="mb-6 text-xl font-light">{d.vehicle.pricing}</h2>
            <DefinitionList items={pricing} />
            <p className="mt-5 text-xs leading-relaxed text-silver">{d.vehicle.depositNote}</p>
            <h3 className="eyebrow mb-5 mt-10 !font-sans">{d.vehicle.estimate}</h3>
            <AvailabilitySearch locale={locale} vehicleSlug={v.slug} layout="stacked" {...searchProps(d, settings, v.minDays)} />
          </div>
          <ButtonLink href={`/${locale}/booking?vehicle=${v.slug}`} size="lg" className="mt-6 w-full">{d.vehicle.reserve}</ButtonLink>
        </aside>
      </section>
    </>
  );
}
