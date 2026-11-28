import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getContentPage } from "@/lib/data/content";
import { ContentPageView } from "@/components/site/content-page";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.about.title, alternates: alternates(locale, "/about") };
}

export default async function Page({ params }: PageProps<"/[locale]/about">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, settings] = await Promise.all([getDictionary(locale), getSettings()]);
  const page = await getContentPage("about", settings);
  return <ContentPageView page={page} locale={locale} d={d} title={d.about.title} intro={d.about.description} draftNotice={undefined} />;
}
