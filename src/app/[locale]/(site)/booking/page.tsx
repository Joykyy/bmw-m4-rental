import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getFeaturedVehicle, getVehicleBySlug } from "@/lib/data/vehicles";
import { searchProps } from "@/lib/booking-ui";
import { AvailabilitySearch } from "@/components/booking/availability-search";
import { Stepper } from "@/components/booking/stepper";
import { Notice, PageHeader } from "@/components/ui/misc";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/booking">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.booking.title, alternates: alternates(locale, "/booking") };
}

export default async function BookingPage({ params, searchParams }: PageProps<"/[locale]/booking">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const slug = typeof sp.vehicle === "string" ? sp.vehicle : null;
  const [d, settings, vehicle] = await Promise.all([getDictionary(locale), getSettings(), slug ? getVehicleBySlug(slug) : getFeaturedVehicle()]);
  if (!vehicle) notFound();
  return (
    <>
      <PageHeader eyebrow={d.nav.booking} title={d.booking.title} intro={<Stepper steps={d.booking.steps} current={0} />} />
      <section className="container-luxe max-w-5xl py-14 sm:py-20">
        {!settings.booking.bookingsEnabled && <Notice tone="warn" className="mb-8">{d.search.bookingsClosed}</Notice>}
        <AvailabilitySearch locale={locale} vehicleSlug={vehicle.slug} layout="stacked" {...searchProps(d, settings, vehicle.minDays)} />
      </section>
    </>
  );
}
