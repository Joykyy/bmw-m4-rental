import { env } from "@/lib/env";
import type { Locale } from "@/lib/i18n/config";
import type { Settings } from "@/lib/settings-schema";
import type { Vehicle } from "@/lib/types";

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  // JSON.stringify output with "<" escaped cannot break out of the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function localBusinessJsonLd(s: Settings, v: Vehicle | null, locale: Locale) {
  const b = s.business;
  return {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    name: b.name || "M4 Montréal",
    url: `${env.siteUrl}/${locale}`,
    ...(b.phone && { telephone: b.phone }),
    ...(b.email && { email: b.email }),
    address: {
      "@type": "PostalAddress",
      addressLocality: b.city || "Montréal",
      addressRegion: b.province || "QC",
      addressCountry: "CA",
      ...(b.addressLine && { streetAddress: b.addressLine }),
      ...(b.postalCode && { postalCode: b.postalCode }),
    },
    areaServed: { "@type": "City", name: "Montréal" },
    currenciesAccepted: "CAD",
    ...(v && {
      makesOffer: {
        "@type": "Offer",
        priceCurrency: "CAD",
        priceSpecification: { "@type": "UnitPriceSpecification", price: v.dailyRateCents / 100, priceCurrency: "CAD", unitCode: "DAY" },
        itemOffered: { "@type": "Car", name: `${v.make} ${v.model} ${v.trim}`.trim(), brand: { "@type": "Brand", name: v.make }, ...(v.year && { modelDate: String(v.year) }) },
      },
    }),
    ...([b.instagram, b.facebook, b.tiktok].some(Boolean) && { sameAs: [b.instagram, b.facebook, b.tiktok].filter(Boolean) }),
  };
}

export function alternates(locale: Locale, path: string) {
  return { canonical: `/${locale}${path}`, languages: { "fr-CA": `/fr${path}`, "en-CA": `/en${path}` } };
}
