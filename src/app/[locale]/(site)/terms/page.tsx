import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getContentPage } from "@/lib/data/content";
import { ContentPageView } from "@/components/site/content-page";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.legal.termsTitle, alternates: alternates(locale, "/terms") };
}

export default async function Page({ params }: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, settings] = await Promise.all([getDictionary(locale), getSettings()]);
  const page = await getContentPage("terms", settings);
  return <ContentPageView page={page} locale={locale} d={d} title={d.legal.termsTitle} intro={undefined} draftNotice={d.legal.draftNotice} />;
}
