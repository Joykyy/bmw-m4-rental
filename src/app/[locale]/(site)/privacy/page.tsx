import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getContentPage } from "@/lib/data/content";
import { ContentPageView } from "@/components/site/content-page";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.legal.privacyTitle, alternates: alternates(locale, "/privacy") };
}

export default async function Page({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, settings] = await Promise.all([getDictionary(locale), getSettings()]);
  const page = await getContentPage("privacy", settings);
  return <ContentPageView page={page} locale={locale} d={d} title={d.legal.privacyTitle} intro={undefined} draftNotice={d.legal.draftNotice} />;
}
