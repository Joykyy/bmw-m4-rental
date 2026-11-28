import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { PageHeader } from "@/components/ui/misc";
import { ContactForm } from "@/components/site/contact-form";
import { env } from "@/lib/env";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.contact.title, description: d.contact.description, alternates: alternates(locale, "/contact") };
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const [d, settings] = await Promise.all([getDictionary(locale), getSettings()]);
  const b = settings.business;
  const address = [b.addressLine, b.city, b.province, b.postalCode].filter(Boolean).join(", ");
  const area = pick(locale, b.pickupArea.fr, b.pickupArea.en);
  const hours = pick(locale, b.hours.fr, b.hours.en);
  const mapQuery = b.mapQuery || address;
  const socials = [{ l: "Instagram", h: b.instagram }, { l: "Facebook", h: b.facebook }, { l: "TikTok", h: b.tiktok }].filter((s) => s.h);

  return (
    <>
      <PageHeader eyebrow={d.nav.contact} title={d.contact.title} intro={d.contact.description} />
      <section className="container-luxe grid gap-16 py-16 sm:py-24 lg:grid-cols-[1.3fr_1fr] lg:gap-24">
        <div className="relative">
          <ContactForm
            locale={locale}
            turnstileSiteKey={env.turnstileSiteKey || undefined}
            labels={{ ...d.contact, invalid: locale === "fr" ? "Veuillez vérifier ce champ." : "Please check this field." }}
          />
        </div>
        <aside className="space-y-10 text-sm">
          <div>
            <p className="eyebrow mb-3">{d.contact.title}</p>
            <ul className="space-y-1.5 text-paper">
              {b.phone && <li><a href={`tel:${b.phone.replace(/[^+\d]/g, "")}`} className="hover:text-gold">{b.phone}</a></li>}
              {b.email && <li><a href={`mailto:${b.email}`} className="hover:text-gold">{b.email}</a></li>}
              {!b.phone && !b.email && <li className="text-silver">—</li>}
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-3">{d.contact.location}</p>
            <p className="text-paper">{address || "Montréal, QC"}</p>
            {area && <p className="mt-1 text-silver">{area}</p>}
          </div>
          {hours && (
            <div>
              <p className="eyebrow mb-3">{d.contact.hours}</p>
              <p className="whitespace-pre-line text-paper">{hours}</p>
            </div>
          )}
          {socials.length > 0 && (
            <div>
              <p className="eyebrow mb-3">{d.contact.follow}</p>
              <ul className="flex gap-5">{socials.map((s) => <li key={s.l}><a href={s.h} target="_blank" rel="noopener noreferrer" className="text-paper hover:text-gold">{s.l}</a></li>)}</ul>
            </div>
          )}
          {env.mapsEmbedKey && mapQuery && (
            <iframe
              title={d.contact.location}
              className="aspect-[4/3] w-full rounded-sm border border-line grayscale invert-[0.92] contrast-[0.9]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(env.mapsEmbedKey)}&q=${encodeURIComponent(mapQuery)}&language=${locale}`}
            />
          )}
        </aside>
      </section>
    </>
  );
}
