import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth";
import { AuthShell } from "@/components/site/auth-shell";
import { NewPasswordForm } from "@/components/site/auth-forms";

export default async function PasswordPage({ params }: PageProps<"/[locale]/account/password">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  await requireUser(locale);
  const d = await getDictionary(locale);
  return (
    <AuthShell title={d.auth.newPasswordTitle}>
      <NewPasswordForm locale={locale} l={d.auth} />
    </AuthShell>
  );
}
