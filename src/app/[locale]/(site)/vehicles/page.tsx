import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, pick } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getPublishedVehicles } from "@/lib/data/vehicles";
import { formatMoney } from "@/lib/format";
import { PageHeader, EmptyState, Badge } from "@/components/ui/misc";
import { VehicleVisual } from "@/components/site/vehicle-visual";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/vehicles">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.fleet.title, description: d.fleet.description, alternates: alternates(locale, "/vehicles") };
}

export default async function FleetPage({ params }: PageProps<"/[locale]/vehicles">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, vehicles] = await Promise.all([getDictionary(locale), getPublishedVehicles()]);
  return (
    <>
      <PageHeader eyebrow={d.nav.vehicle} title={d.fleet.title} intro={d.fleet.description} />
      <section className="container-luxe py-16 sm:py-24">
        {vehicles.length === 0 ? (
          <EmptyState title={d.fleet.empty} />
        ) : (
          <ul className="grid gap-10 md:grid-cols-2">
            {vehicles.map((v) => {
              const name = `${v.make} ${v.model} ${v.trim}`.trim();
              return (
                <li key={v.id}>
                  <Link href={`/${locale}/vehicles/${v.slug}`} className="group block">
                    <VehicleVisual src={v.images[0]?.url} alt={pick(locale, v.images[0]?.alt.fr, v.images[0]?.alt.en) || name} label={v.model} className="aspect-[16/10] rounded-sm transition-opacity duration-500 group-hover:opacity-90" sizes="(min-width: 768px) 50vw, 100vw" />
                    <div className="mt-5 flex items-start justify-between gap-6">
                      <div>
                        <h2 className="text-2xl font-light">{name}</h2>
                        <p className="mt-1 text-sm text-silver">{pick(locale, v.headline.fr, v.headline.en)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-xl text-paper">{formatMoney(v.dailyRateCents, locale)}</p>
                        <p className="text-xs text-silver">{d.featured.perDay}</p>
                      </div>
                    </div>
                    <Badge tone={v.status === "available" ? "ok" : "neutral"} className="mt-4">{d.vehicle.status[v.status]}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
