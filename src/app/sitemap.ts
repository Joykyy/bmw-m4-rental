import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { locales } from "@/lib/i18n/config";
import { getPublishedVehicles } from "@/lib/data/vehicles";

export const revalidate = 3600;

const PUBLIC_PATHS = ["", "/vehicles", "/requirements", "/faq", "/about", "/policies", "/contact", "/privacy", "/terms"];

/** Public pages in both languages, with hreflang alternates. Account, booking and admin pages are excluded. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const vehicles = await getPublishedVehicles().catch(() => []);
  const paths = [...PUBLIC_PATHS, ...vehicles.map((v) => `/vehicles/${v.slug}`)];
  return paths.flatMap((p) =>
    locales.map((locale) => ({
      url: `${env.siteUrl}/${locale}${p}`,
      changeFrequency: p === "" || p.startsWith("/vehicles") ? ("weekly" as const) : ("monthly" as const),
      priority: p === "" ? 1 : p.startsWith("/vehicles") ? 0.9 : 0.5,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l === "fr" ? "fr-CA" : "en-CA", `${env.siteUrl}/${l}${p}`])) },
    })),
  );
}
