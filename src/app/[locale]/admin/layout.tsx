import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { integrations, stripeMode } from "@/lib/env";
import { getAllSettings } from "@/lib/data/admin-settings";
import { AdminNav, type NavItem } from "@/components/admin/admin-nav";
import { Notice } from "@/components/ui/misc";
import Link from "next/link";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  if (!integrations.supabase) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-3xl font-light">Admin</h1>
        <Notice tone="warn" className="mt-6">
          {locale === "fr"
            ? "Supabase n'est pas connecté. Configurez les variables d'environnement Supabase (voir docs/SETUP.md) pour activer l'administration."
            : "Supabase is not connected. Set the Supabase environment variables (see docs/SETUP.md) to enable the admin area."}
        </Notice>
      </main>
    );
  }
  const user = await requireStaff(locale);
  const t = tr(locale);
  const settings = await getAllSettings();
  const a = (s: string) => `/${locale}/admin${s}`;
  const items: NavItem[] = [
    { href: a(""), label: t("Vue d'ensemble", "Overview"), icon: "LayoutDashboard" },
    { href: a("/reservations"), label: t("Réservations", "Reservations"), icon: "ReceiptText" },
    { href: a("/calendar"), label: t("Calendrier", "Calendar"), icon: "CalendarDays" },
    { href: a("/renters"), label: t("Vérification", "Renter verification"), icon: "Users" },
    { href: a("/deposits"), label: t("Dépôts", "Deposits"), icon: "Landmark" },
    { href: a("/incidents"), label: t("Incidents", "Incidents"), icon: "FileWarning" },
    { href: a("/inspections"), label: t("Inspections", "Inspections"), icon: "ClipboardCheck" },
    { href: a("/fleet"), label: t("Flotte", "Fleet"), icon: "Car" },
    { href: a("/reports"), label: t("Paiements et rapports", "Payments & reports"), icon: "Gauge" },
    { href: a("/content"), label: t("Contenu", "Content"), icon: "FileText" },
    { href: a("/settings"), label: t("Paramètres", "Settings"), icon: "Settings" },
  ];
  const c = settings.compliance;
  const warnings: string[] = [];
  if (!settings.booking.bookingsEnabled) warnings.push(t("Les réservations en ligne sont fermées.", "Online bookings are closed."));
  if (!c.insuranceConfirmed) warnings.push(t("Assurance commerciale non confirmée.", "Commercial insurance not confirmed."));
  if (!c.legalReviewCompleted) warnings.push(t("Révision juridique non complétée.", "Legal review not completed."));
  if (!c.taxesConfirmed) warnings.push(t("Taux de taxes non confirmés par un comptable.", "Tax rates not confirmed by an accountant."));
  if (!integrations.stripe) warnings.push(t("Stripe n'est pas connecté.", "Stripe is not connected."));
  if (!integrations.email) warnings.push(t("Le courriel (Resend) n'est pas connecté : aucun avis n'est envoyé.", "Email (Resend) is not connected: no notifications are sent."));

  return (
    <div className="min-h-dvh bg-ink">
      <AdminNav items={items} brand="Admin" siteHref={`/${locale}`} siteLabel={t("Site public", "Public site")} />
      <div className="lg:pl-60">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-xs text-silver sm:px-8">
          <span>
            {user.fullName || user.email} · {user.role}
            {integrations.stripe && <span className={stripeMode === "test" ? "ml-3 text-warn" : "ml-3 text-ok"}>Stripe {stripeMode === "test" ? t("mode test", "test mode") : t("mode réel", "live mode")}</span>}
          </span>
          <Link href={locale === "fr" ? "/en/admin" : "/fr/admin"} className="uppercase tracking-[0.14em] hover:text-paper">{locale === "fr" ? "EN" : "FR"}</Link>
        </div>
        {warnings.length > 0 && (
          <div className="border-b border-warn/20 bg-warn/[0.04] px-4 py-2.5 text-xs text-warn sm:px-8">
            {t("À régler avant le lancement : ", "Before launch: ")}
            {warnings.join(" · ")} <Link href={`/${locale}/admin/settings`} className="underline underline-offset-2">{t("Paramètres", "Settings")}</Link>
          </div>
        )}
        <main id="main">{children}</main>
      </div>
    </div>
  );
}
