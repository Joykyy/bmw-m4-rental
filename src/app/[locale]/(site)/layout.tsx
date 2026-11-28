import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { hasLocale } from "@/lib/i18n/config";
import { getSettings } from "@/lib/data/settings";
import { getSessionUser } from "@/lib/auth";
import { notFound } from "next/navigation";

export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const [d, settings, user] = await Promise.all([getDictionary(locale), getSettings(), getSessionUser()]);
  return (
    <>
      <SiteHeader locale={locale} brand={settings.business.name || d.meta.siteName} labels={d.nav} signedIn={Boolean(user)} />
      <main id="main">{children}</main>
      <SiteFooter locale={locale} d={d} settings={settings} />
    </>
  );
}
