import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { AuthShell } from "@/components/site/auth-shell";
import { SignInForm } from "@/components/site/auth-forms";
import { Notice } from "@/components/ui/misc";

export async function generateMetadata({ params }: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(locale)) return {};
  const d = await getDictionary(locale);
  return { title: d.auth.signInTitle, robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const sp = await searchParams;
  const d = await getDictionary(locale);
  return (
    <AuthShell title={d.auth.signInTitle}>
      {sp.error === "link" && <Notice tone="danger" className="mb-6">{d.auth.errorLink}</Notice>}
      <SignInForm locale={locale} l={d.auth} next={typeof sp.next === "string" ? sp.next : undefined} />
    </AuthShell>
  );
}
