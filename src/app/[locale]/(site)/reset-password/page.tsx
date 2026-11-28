import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AuthShell } from "@/components/site/auth-shell";
import { ResetForm } from "@/components/site/auth-forms";

export async function generateMetadata({ params }: PageProps<"/[locale]/reset-password">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.auth.resetTitle, robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/reset-password">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const d = await getDictionary(locale);
  return (
    <AuthShell title={d.auth.resetTitle}>
      <ResetForm locale={locale} l={d.auth} />
    </AuthShell>
  );
}
