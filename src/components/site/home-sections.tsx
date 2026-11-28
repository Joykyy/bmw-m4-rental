import Link from "next/link";
import { ArrowRight, Gauge, ReceiptText, ShieldCheck, Sparkles, UserRound, Wrench } from "lucide-react";
import type { Locale } from "@/lib/i18n/config";
import { pick } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t } from "@/lib/i18n/interpolate";
import type { Settings } from "@/lib/settings-schema";
import type { Vehicle } from "@/lib/types";
import type { Testimonial } from "@/lib/data/content";
import { formatMoney } from "@/lib/format";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { VehicleVisual } from "./vehicle-visual";

export function Hero({ locale, d, imageUrl }: { locale: Locale; d: Dictionary; imageUrl?: string | null }) {
  return (
    <section className="relative isolate flex min-h-[92svh] items-end overflow-hidden">
      <VehicleVisual src={imageUrl} alt={locale === "fr" ? "BMW M4 Competition" : "BMW M4 Competition"} priority zoom className="absolute inset-0 -z-10" labelClassName="bottom-auto top-[18%] sm:top-[16%]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/30 to-transparent" aria-hidden />
      <div className="container-luxe pb-20 pt-40 sm:pb-28">
        <p className="eyebrow animate-fade-up mb-6">{d.hero.eyebrow}</p>
        <h1 className="animate-fade-up max-w-4xl text-5xl font-light leading-[1.02] text-paper [animation-delay:120ms] sm:text-7xl lg:text-8xl">{d.hero.title}</h1>
        <p className="animate-fade-up mt-6 max-w-xl text-lg leading-relaxed text-silver [animation-delay:240ms]">{d.hero.subtitle}</p>
        <div className="animate-fade-up mt-10 flex flex-wrap gap-4 [animation-delay:360ms]">
          <ButtonLink href={`/${locale}/vehicles/bmw-m4-competition`} variant="light" size="lg">{d.hero.explore}</ButtonLink>
          <ButtonLink href={`/${locale}/booking`} variant="secondary" size="lg">{d.hero.reserve}</ButtonLink>
        </div>
      </div>
    </section>
  );
}

export function FeaturedVehicle({ locale, d, vehicle, settings }: { locale: Locale; d: Dictionary; vehicle: Vehicle; settings: Settings }) {
  const tbc = d.featured.toBeConfirmed;
  const transmission = pick(locale, vehicle.transmission.fr, vehicle.transmission.en) || tbc;
  const specs = [
    { label: d.featured.transmission, value: transmission },
    { label: d.featured.seats, value: vehicle.seats ? String(vehicle.seats) : tbc },
    { label: d.featured.mileage, value: vehicle.mileageAllowanceKmPerDay ? t(d.featured.kmPerDay, { km: vehicle.mileageAllowanceKmPerDay }) : tbc },
    { label: d.featured.deposit, value: formatMoney(vehicle.depositCents, locale) },
    { label: d.featured.requirements, value: t(d.featured.requirementsSummary, { age: settings.eligibility.minAge, years: settings.eligibility.minLicenceYears }) },
  ];
  const name = `${vehicle.make} ${vehicle.model} ${vehicle.trim}`.trim();
  return (
    <section className="border-t border-line py-24 sm:py-32">
      <div className="container-luxe grid items-center gap-12 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
        <VehicleVisual src={vehicle.images[0]?.url} alt={pick(locale, vehicle.images[0]?.alt.fr, vehicle.images[0]?.alt.en) || name} className="aspect-[16/10] w-full rounded-sm" sizes="(min-width: 1024px) 60vw, 100vw" label={vehicle.model} />
        <div>
          <p className="eyebrow mb-4">{d.featured.eyebrow}</p>
          <h2 className="text-4xl font-light sm:text-5xl">{name}</h2>
          {vehicle.year && <p className="mt-2 text-sm text-silver">{vehicle.year}</p>}
          <p className="mt-6 font-display text-3xl font-light text-paper">
            {formatMoney(vehicle.dailyRateCents, locale)} <span className="text-base text-silver">CAD {d.featured.perDay}</span>
          </p>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {specs.map((s) => (
              <div key={s.label} className="flex items-baseline justify-between gap-6 py-3.5 text-sm">
                <dt className="text-silver">{s.label}</dt>
                <dd className="text-right text-paper">{s.value}</dd>
              </div>
            ))}
          </dl>
          <ButtonLink href={`/${locale}/vehicles/${vehicle.slug}`} variant="secondary" className="mt-8">
            {d.featured.view} <ArrowRight className="size-4" strokeWidth={1.5} />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

const whyIcons = [Gauge, ReceiptText, UserRound, ShieldCheck, Wrench, Sparkles];

export function WhyChooseUs({ d }: { d: Dictionary }) {
  return (
    <section className="border-t border-line bg-ink-2 py-24 sm:py-32">
      <div className="container-luxe">
        <SectionHeading eyebrow={d.why.eyebrow} title={d.why.title} />
        <ul className="mt-16 grid gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {d.why.items.map((item, i) => {
            const Icon = whyIcons[i % whyIcons.length];
            return (
              <li key={item.title} className="group bg-ink-2 p-8 transition-colors duration-500 hover:bg-graphite sm:p-10">
                <Icon className="size-5 text-gold" strokeWidth={1.25} aria-hidden />
                <h3 className="mt-6 text-lg font-normal text-paper">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-silver">{item.body}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function HowItWorks({ d }: { d: Dictionary }) {
  return (
    <section className="border-t border-line py-24 sm:py-32">
      <div className="container-luxe">
        <SectionHeading eyebrow={d.how.eyebrow} title={d.how.title} />
        <ol className="mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
          {d.how.steps.map((s, i) => (
            <li key={s.title} className="border-t border-line pt-6">
              <span className="font-display text-sm tabular-nums text-gold">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 text-base font-normal text-paper">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-silver">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Testimonials({ d, items, locale }: { d: Dictionary; items: Testimonial[]; locale: Locale }) {
  return (
    <section className="border-t border-line bg-ink-2 py-24 sm:py-32">
      <div className="container-luxe">
        <SectionHeading eyebrow={d.testimonials.eyebrow} title={d.testimonials.title} />
        {items.length === 0 ? (
          <p className="mt-10 text-sm text-silver-2">{d.testimonials.empty}</p>
        ) : (
          <ul className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((r) => (
              <li key={r.id} className="flex flex-col justify-between rounded-sm border border-line p-8">
                <blockquote className="text-base leading-relaxed text-paper">“{r.body}”</blockquote>
                <footer className="mt-8 text-xs uppercase tracking-[0.16em] text-silver">
                  {r.name}
                  {r.rentedOn && <span className="text-silver-2"> · {new Date(r.rentedOn).toLocaleDateString(locale === "fr" ? "fr-CA" : "en-CA", { month: "long", year: "numeric" })}</span>}
                </footer>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function ClosingCta({ locale, d }: { locale: Locale; d: Dictionary }) {
  return (
    <section className="border-t border-line py-24 sm:py-32">
      <div className="container-luxe flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-end">
        <div>
          <h2 className="text-4xl font-light sm:text-6xl">{d.cta.title}</h2>
          <p className="mt-5 max-w-lg text-silver">{d.cta.body}</p>
        </div>
        <ButtonLink href={`/${locale}/booking`} size="lg">{d.cta.button}</ButtonLink>
      </div>
    </section>
  );
}

export function SearchPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="search-title" className="relative z-10 -mt-12 sm:-mt-16">
      <div className="container-luxe">
        <div className="rounded-sm border border-line bg-graphite/90 p-6 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-8">
          <h2 id="search-title" className="eyebrow mb-6 !font-sans">{title}</h2>
          {children}
        </div>
      </div>
    </section>
  );
}

export { Link };
