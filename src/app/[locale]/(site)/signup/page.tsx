import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AuthShell } from "@/components/site/auth-shell";
import { SignUpForm } from "@/components/site/auth-forms";

export async function generateMetadata({ params }: PageProps<"/[locale]/signup">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.auth.signUpTitle, robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/signup">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const sp = await searchParams;
  const d = await getDictionary(locale);
  return (
    <AuthShell title={d.auth.signUpTitle}>
      <SignUpForm locale={locale} l={d.auth} next={typeof sp.next === "string" ? sp.next : undefined} />
    </AuthShell>
  );
}
