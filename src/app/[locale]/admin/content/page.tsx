import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { defaultPage } from "@/lib/content-defaults";
import { formatDateTime } from "@/lib/format";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Badge, EmptyState, Notice } from "@/components/ui/misc";
import { FaqItemForm, ImportFaqButton, MessageHandledButton, PageEditor, TemplateActions, TemplateEditor, TestimonialActions, TestimonialForm, type FaqRow } from "@/components/admin/content-editors";
import { cn } from "@/lib/cn";

const TABS = ["faq", "pages", "testimonials", "agreements", "messages"] as const;
const PAGES = ["policies", "privacy", "terms", "about"] as const;

export default async function ContentAdmin({ params, searchParams }: PageProps<"/[locale]/admin/content">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireStaff(locale);
  const isOwner = user.role === "owner";
  const t = tr(locale);
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as (typeof TABS)[number]) : "faq";
  const db = createSupabaseAdmin()!;
  const labels: Record<(typeof TABS)[number], string> = { faq: "FAQ", pages: t("Pages", "Pages"), testimonials: t("Avis clients", "Testimonials"), agreements: t("Modèles de contrat", "Agreement templates"), messages: t("Messages", "Messages") };

  let body: React.ReactNode = null;
  if (tab === "faq") {
    const { data } = await db.from("faq_items").select("*").order("sort_order");
    body = (
      <div className="space-y-6">
        {!data?.length && <Notice>{t("La FAQ affichée sur le site est la version par défaut, générée à partir des paramètres. Importez-la pour la modifier.", "The site shows the default FAQ, generated from settings. Import it to edit.")} <span className="mt-3 block"><ImportFaqButton locale={locale} /></span></Notice>}
        {(data ?? []).map((f) => (
          <details key={f.id} className="rounded-sm border border-line bg-graphite/40">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-sm"><span className="text-paper">{locale === "fr" ? f.question_fr : f.question_en}</span>{!f.is_published && <Badge tone="warn">{t("Masquée", "Hidden")}</Badge>}</summary>
            <div className="border-t border-line p-5"><FaqItemForm item={f as FaqRow} locale={locale} /></div>
          </details>
        ))}
        <Panel title={t("Nouvelle question", "New question")}><FaqItemForm locale={locale} /></Panel>
      </div>
    );
  } else if (tab === "pages") {
    const settings = await getAllSettings();
    const { data } = await db.from("content_pages").select("*");
    const slug = (PAGES as readonly string[]).includes(String(sp.page)) ? (sp.page as (typeof PAGES)[number]) : "policies";
    const row = data?.find((p) => p.slug === slug);
    const fallback = defaultPage(slug, settings);
    const names: Record<string, string> = { policies: t("Politiques de location", "Rental policies"), privacy: t("Confidentialité", "Privacy"), terms: t("Conditions", "Terms"), about: t("À propos", "About") };
    body = (
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {PAGES.map((p) => {
            const r = data?.find((x) => x.slug === p);
            return <Link key={p} href={`/${locale}/admin/content?tab=pages&page=${p}`} className={cn("rounded-sm border px-3 py-1.5 text-sm", p === slug ? "border-gold text-paper" : "border-line text-silver hover:text-paper")}>{names[p]} {r?.legal_reviewed ? "✓" : ""}</Link>;
          })}
        </div>
        {!row && <Notice tone="warn">{t("Cette page affiche le texte par défaut (ébauche). Enregistrez-la pour la personnaliser.", "This page shows the default text (draft). Save it to customise.")}</Notice>}
        {row && !row.legal_reviewed && <Notice tone="warn">{t("Ébauche : le site l'indique aux visiteurs jusqu'à la confirmation d'une révision juridique.", "Draft: the site says so to visitors until a legal review is confirmed.")}</Notice>}
        <Panel title={names[slug]}><PageEditor key={slug} slug={slug} fr={row?.body_fr ?? fallback.body.fr} en={row?.body_en ?? fallback.body.en} reviewed={Boolean(row?.legal_reviewed)} isOwner={isOwner} locale={locale} /></Panel>
      </div>
    );
  } else if (tab === "testimonials") {
    const { data } = await db.from("testimonials").select("*").order("created_at", { ascending: false });
    body = (
      <div className="space-y-6">
        <Notice>{t("Seuls de vrais avis de clients, avec leur consentement écrit, peuvent être publiés. Le site n'affiche aucune section d'avis tant qu'aucun n'est approuvé.", "Only real customer reviews, with written consent, may be published. The site shows no review section until one is approved.")}</Notice>
        {!data?.length ? <EmptyState title={t("Aucun avis.", "No testimonials.")} /> : (
          <ul className="space-y-3">
            {data.map((x) => (
              <li key={x.id} className="rounded-sm border border-line p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-paper">{x.display_name} · {x.language.toUpperCase()}{x.rating ? ` · ${x.rating}/5` : ""}{x.rented_on ? ` · ${x.rented_on}` : ""}</span>
                  <Badge tone={x.status === "approved" ? "ok" : x.status === "rejected" ? "danger" : "warn"}>{x.status}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-silver">{x.body}</p>
                <div className="mt-3"><TestimonialActions id={x.id} status={x.status} locale={locale} /></div>
              </li>
            ))}
          </ul>
        )}
        <Panel title={t("Ajouter un avis reçu", "Add a review you received")}><TestimonialForm locale={locale} /></Panel>
      </div>
    );
  } else if (tab === "agreements") {
    const { data } = await db.from("agreement_templates").select("id, version, is_active, legal_reviewed, created_at, body_fr, body_en").eq("name", "standard").order("version", { ascending: false });
    const active = data?.find((x) => x.is_active) ?? data?.[0];
    body = (
      <div className="space-y-6">
        <Notice tone="warn">{t("Le modèle fourni est une ébauche de départ, non révisée par un juriste. Faites réviser le texte avant d'ouvrir les réservations. Les versions ne sont jamais modifiées : chaque changement crée une nouvelle version.", "The supplied template is a starting draft, not reviewed by a lawyer. Have the text reviewed before opening bookings. Versions are never edited: each change creates a new version.")}</Notice>
        <Panel title={t("Versions", "Versions")}>
          {!data?.length ? <p className="text-sm text-silver-2">{t("Aucun modèle.", "No templates.")}</p> : (
            <ul className="divide-y divide-line">
              {data.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span className="text-paper">v{v.version} <span className="ml-2 text-xs text-silver">{formatDateTime(v.created_at, locale, "PP p")}</span></span>
                  <span className="flex gap-2">{v.is_active && <Badge tone="ok">{t("Active", "Active")}</Badge>}<Badge tone={v.legal_reviewed ? "ok" : "danger"}>{v.legal_reviewed ? t("Révisée", "Reviewed") : t("Non révisée", "Not reviewed")}</Badge></span>
                  <TemplateActions id={v.id} active={v.is_active} reviewed={v.legal_reviewed} isOwner={isOwner} locale={locale} />
                </li>
              ))}
            </ul>
          )}
          {!isOwner && <p className="mt-3 text-xs text-silver-2">{t("Seul le propriétaire peut activer une version ou confirmer sa révision.", "Only the owner can activate a version or confirm its review.")}</p>}
        </Panel>
        <Panel title={t("Nouvelle version", "New version")}><TemplateEditor fr={active?.body_fr ?? ""} en={active?.body_en ?? ""} locale={locale} /></Panel>
      </div>
    );
  } else {
    const { data } = await db.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(100);
    body = !data?.length ? <EmptyState title={t("Aucun message.", "No messages.")} /> : (
      <ul className="space-y-3">
        {data.map((m) => (
          <li key={m.id} className={cn("rounded-sm border p-4 text-sm", m.handled_at ? "border-line opacity-60" : "border-gold/40")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-paper">{m.name} · <a className="underline underline-offset-4" href={`mailto:${m.email}`}>{m.email}</a>{m.phone ? ` · ${m.phone}` : ""}</span>
              <span className="text-xs text-silver">{formatDateTime(m.created_at, locale, "PP p")}</span>
            </div>
            <p className="mt-2 text-paper">{m.subject}</p>
            <p className="mt-1 whitespace-pre-wrap text-silver">{m.message}</p>
            {!m.handled_at && <div className="mt-3"><MessageHandledButton id={m.id} locale={locale} /></div>}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <AdminPage title={t("Contenu", "Content")}>
      <nav aria-label={t("Onglets", "Tabs")} className="mb-8 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((k) => <Link key={k} href={`/${locale}/admin/content?tab=${k}`} aria-current={k === tab ? "page" : undefined} className={cn("-mb-px whitespace-nowrap border-b px-4 py-2.5 text-sm", k === tab ? "border-gold text-paper" : "border-transparent text-silver hover:text-paper")}>{labels[k]}</Link>)}
      </nav>
      {body}
    </AdminPage>
  );
}
