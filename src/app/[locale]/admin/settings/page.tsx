import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { getAllSettings } from "@/lib/data/admin-settings";
import { integrations, stripeMode } from "@/lib/env";
import { SETTINGS_SECTIONS } from "@/lib/settings-fields";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { SettingsForm } from "@/components/admin/settings-form";
import { cn } from "@/lib/cn";

export default async function SettingsAdmin({ params, searchParams }: PageProps<"/[locale]/admin/settings">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireStaff(locale);
  const t = tr(locale);
  const sp = await searchParams;
  const settings = await getAllSettings();
  const active = SETTINGS_SECTIONS.find((s) => s.key === sp.section) ?? SETTINGS_SECTIONS[0];
  const status = [
    { name: "Supabase", ok: integrations.supabase },
    { name: `Stripe${integrations.stripe ? ` (${stripeMode})` : ""}`, ok: integrations.stripe },
    { name: "Resend", ok: integrations.email },
    { name: "Turnstile", ok: integrations.turnstile },
    { name: "Upstash", ok: integrations.rateLimit },
  ];

  return (
    <AdminPage title={t("Paramètres", "Settings")} description={t("Chaque modification est journalisée.", "Every change is logged.")}>
      <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
        <nav aria-label={t("Sections", "Sections")}>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {SETTINGS_SECTIONS.map((s) => (
              <li key={s.key}>
                <Link href={`/${locale}/admin/settings?section=${s.key}`} aria-current={s.key === active.key ? "page" : undefined} className={cn("block whitespace-nowrap rounded-sm px-3 py-2 text-sm", s.key === active.key ? "bg-graphite-2 text-paper" : "text-silver hover:text-paper")}>
                  {locale === "fr" ? s.title[0] : s.title[1]}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-8 hidden space-y-2 text-xs lg:block">
            <p className="eyebrow mb-3">{t("Intégrations", "Integrations")}</p>
            {status.map((s) => <p key={s.name} className="flex items-center justify-between"><span className="text-silver">{s.name}</span><Badge tone={s.ok ? "ok" : "warn"}>{s.ok ? t("Connecté", "Connected") : t("Absent", "Missing")}</Badge></p>)}
            <p className="pt-2 text-silver-2">{t("Les clés se configurent dans les variables d'environnement (docs/SETUP.md), jamais ici.", "Keys are set in environment variables (docs/SETUP.md), never here.")}</p>
          </div>
        </nav>
        <Panel title={locale === "fr" ? active.title[0] : active.title[1]}>
          {active.intro && <p className="mb-6 max-w-2xl text-sm text-silver">{locale === "fr" ? active.intro[0] : active.intro[1]}</p>}
          <SettingsForm key={active.key} section={active} initial={settings[active.key] as Record<string, unknown>} locale={locale} readOnly={active.ownerOnly && user.role !== "owner"} />
        </Panel>
      </div>
    </AdminPage>
  );
}
