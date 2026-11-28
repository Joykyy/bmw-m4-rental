"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { activateTemplate, createTemplateVersion, createTestimonial, deleteFaqItem, importDefaultFaq, markMessageHandled, markTemplateReviewed, saveContentPage, saveFaqItem, setTestimonialStatus } from "@/lib/actions/admin/content";
import { AGREEMENT_VARIABLES } from "@/lib/agreement";
import type { Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { ConfirmAction } from "./confirm-action";

type R = { ok: true } | { ok: false; error: string };
const mk = (locale: Locale) => (fr: string, en: string) => (locale === "fr" ? fr : en);

function useRun(locale: Locale) {
  const t = mk(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<R>, okText = t("Enregistré.", "Saved."), after?: () => void) =>
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: okText } : { ok: false, text: errorText(locale)[res.error] ?? res.error });
      if (res.ok) { after?.(); router.refresh(); }
    });
  return { pending, msg, run };
}

function errorText(locale: Locale): Record<string, string> {
  const t = mk(locale);
  return {
    invalid: t("Vérifiez les champs (certains sont trop courts).", "Check the fields (some are too short)."),
    owner_only: t("Réservé au propriétaire.", "Owner only."),
    no_consent: t("Impossible de publier sans le consentement du client.", "Cannot publish without the customer's consent."),
    not_empty: t("La FAQ contient déjà des questions.", "The FAQ already has questions."),
    reservation_not_completed: t("La réservation doit être terminée.", "The reservation must be completed."),
    reason_required: t("Ajoutez une note (5 caractères minimum).", "Add a note (at least 5 characters)."),
  };
}

const Msg = ({ msg }: { msg: { ok: boolean; text: string } | null }) => (msg ? <Notice tone={msg.ok ? "ok" : "danger"}>{msg.text}</Notice> : null);

// ─── FAQ ────────────────────────────────────────────────────────────────
export type FaqRow = { id?: string; category: string; question_fr: string; question_en: string; answer_fr: string; answer_en: string; sort_order: number; is_published: boolean };

export function FaqItemForm({ item, locale, onDone }: { item?: FaqRow; locale: Locale; onDone?: () => void }) {
  const t = mk(locale);
  const blank: FaqRow = { category: "general", question_fr: "", question_en: "", answer_fr: "", answer_en: "", sort_order: 100, is_published: true };
  const [v, setV] = useState<FaqRow>(item ?? blank);
  const { pending, msg, run } = useRun(locale);
  const set = (k: keyof FaqRow) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const pre = item?.id ?? "new";
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => saveFaqItem(v), undefined, () => { if (!item) setV(blank); onDone?.(); }); }}>
      <Field label={t("Question (FR)", "Question (FR)")} htmlFor={`${pre}-qfr`}><Input id={`${pre}-qfr`} value={v.question_fr} onChange={set("question_fr")} required /></Field>
      <Field label={t("Question (EN)", "Question (EN)")} htmlFor={`${pre}-qen`}><Input id={`${pre}-qen`} value={v.question_en} onChange={set("question_en")} required /></Field>
      <Field label={t("Réponse (FR)", "Answer (FR)")} htmlFor={`${pre}-afr`}><Textarea id={`${pre}-afr`} value={v.answer_fr} onChange={set("answer_fr")} required /></Field>
      <Field label={t("Réponse (EN)", "Answer (EN)")} htmlFor={`${pre}-aen`}><Textarea id={`${pre}-aen`} value={v.answer_en} onChange={set("answer_en")} required /></Field>
      <Field label={t("Catégorie", "Category")} htmlFor={`${pre}-cat`}><Input id={`${pre}-cat`} value={v.category} onChange={set("category")} /></Field>
      <Field label={t("Ordre", "Order")} htmlFor={`${pre}-ord`}><Input id={`${pre}-ord`} type="number" value={v.sort_order} onChange={(e) => setV({ ...v, sort_order: Number(e.target.value) })} /></Field>
      <Checkbox checked={v.is_published} onChange={(e) => setV({ ...v, is_published: e.target.checked })} label={t("Publié", "Published")} />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size="sm" loading={pending}>{item ? t("Enregistrer", "Save") : t("Ajouter la question", "Add question")}</Button>
        {item?.id && <Button type="button" size="sm" variant="ghost" onClick={() => run(() => deleteFaqItem(item.id!), t("Supprimé.", "Deleted."))}>{t("Supprimer", "Delete")}</Button>}
        <Msg msg={msg} />
      </div>
    </form>
  );
}

export function ImportFaqButton({ locale }: { locale: Locale }) {
  const t = mk(locale);
  const { pending, msg, run } = useRun(locale);
  return <div className="flex items-center gap-3"><Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => run(importDefaultFaq, t("Importé.", "Imported."))}>{t("Importer la FAQ par défaut pour la modifier", "Import the default FAQ to edit it")}</Button><Msg msg={msg} /></div>;
}

// ─── Pages ──────────────────────────────────────────────────────────────
export function PageEditor({ slug, fr, en, reviewed, isOwner, locale }: { slug: string; fr: string; en: string; reviewed: boolean; isOwner: boolean; locale: Locale }) {
  const t = mk(locale);
  const [bodyFr, setFr] = useState(fr);
  const [bodyEn, setEn] = useState(en);
  const [rev, setRev] = useState(reviewed);
  const { pending, msg, run } = useRun(locale);
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveContentPage(slug, bodyFr, bodyEn, rev)); }} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Field label="Français" htmlFor={`${slug}-fr`}><Textarea id={`${slug}-fr`} className="min-h-96 font-mono text-xs" value={bodyFr} onChange={(e) => setFr(e.target.value)} /></Field>
        <Field label="English" htmlFor={`${slug}-en`}><Textarea id={`${slug}-en`} className="min-h-96 font-mono text-xs" value={bodyEn} onChange={(e) => setEn(e.target.value)} /></Field>
      </div>
      <p className="text-xs text-silver-2">{t("Mise en forme : ## titre, ### sous-titre, - liste, **gras**, [lien](https://…).", "Formatting: ## heading, ### subheading, - list, **bold**, [link](https://…).")}</p>
      {isOwner ? (
        <Checkbox checked={rev} onChange={(e) => setRev(e.target.checked)} label={t("Un juriste a révisé cette version exacte (retire la mention « ébauche » du site).", "A lawyer reviewed this exact version (removes the \"draft\" notice on the site).")} />
      ) : <p className="text-xs text-silver-2">{t("Toute modification remet la page à l'état d'ébauche jusqu'à la confirmation du propriétaire.", "Any edit returns the page to draft until the owner confirms it.")}</p>}
      <div className="flex items-center gap-3"><Button type="submit" size="sm" loading={pending}>{t("Enregistrer", "Save")}</Button><Msg msg={msg} /></div>
    </form>
  );
}

// ─── Testimonials ───────────────────────────────────────────────────────
export function TestimonialForm({ locale }: { locale: Locale }) {
  const t = mk(locale);
  const blank = { display_name: "", body: "", language: locale, rating: "", rented_on: "", consent: false, genuine: false };
  const [v, setV] = useState(blank);
  const { pending, msg, run } = useRun(locale);
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(() => createTestimonial({ display_name: v.display_name, body: v.body, language: v.language as "fr" | "en", rating: v.rating ? Number(v.rating) : undefined, rented_on: v.rented_on || undefined, consent_to_publish: v.consent as true, genuine: v.genuine as true }), t("Ajouté (en attente d'approbation).", "Added (pending approval)."), () => setV(blank)); }}>
      <Field label={t("Nom affiché (ex. : Marc D.)", "Display name (e.g. Marc D.)")} htmlFor="tm-name"><Input id="tm-name" value={v.display_name} onChange={(e) => setV({ ...v, display_name: e.target.value })} required /></Field>
      <Field label={t("Langue", "Language")} htmlFor="tm-lang"><Select id="tm-lang" value={v.language} onChange={(e) => setV({ ...v, language: e.target.value as Locale })}><option value="fr">Français</option><option value="en">English</option></Select></Field>
      <Field label={t("Avis (texte exact du client)", "Review (customer's exact words)")} htmlFor="tm-body" className="sm:col-span-2"><Textarea id="tm-body" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} required /></Field>
      <Field label={t("Note (1 à 5, facultatif)", "Rating (1–5, optional)")} htmlFor="tm-rating"><Input id="tm-rating" type="number" min={1} max={5} value={v.rating} onChange={(e) => setV({ ...v, rating: e.target.value })} /></Field>
      <Field label={t("Date de location", "Rental date")} htmlFor="tm-date"><Input id="tm-date" type="date" value={v.rented_on} onChange={(e) => setV({ ...v, rented_on: e.target.value })} /></Field>
      <Checkbox className="sm:col-span-2" checked={v.genuine} onChange={(e) => setV({ ...v, genuine: e.target.checked })} label={t("Cet avis provient réellement d'un client qui a loué le véhicule.", "This review genuinely comes from a customer who rented the vehicle.")} />
      <Checkbox className="sm:col-span-2" checked={v.consent} onChange={(e) => setV({ ...v, consent: e.target.checked })} label={t("Le client a consenti par écrit à la publication.", "The customer consented in writing to publication.")} />
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" size="sm" loading={pending} disabled={!v.genuine || !v.consent}>{t("Ajouter", "Add")}</Button><Msg msg={msg} /></div>
    </form>
  );
}

export function TestimonialActions({ id, status, locale }: { id: string; status: string; locale: Locale }) {
  const t = mk(locale);
  const { pending, msg, run } = useRun(locale);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "approved" && <Button type="button" size="sm" loading={pending} onClick={() => run(() => setTestimonialStatus(id, "approved"))}>{t("Publier", "Publish")}</Button>}
      {status !== "rejected" && <Button type="button" size="sm" variant="ghost" loading={pending} onClick={() => run(() => setTestimonialStatus(id, "rejected"))}>{status === "approved" ? t("Retirer", "Unpublish") : t("Refuser", "Reject")}</Button>}
      <Msg msg={msg} />
    </div>
  );
}

// ─── Agreement templates ────────────────────────────────────────────────
export function TemplateEditor({ fr, en, locale }: { fr: string; en: string; locale: Locale }) {
  const t = mk(locale);
  const [bodyFr, setFr] = useState(fr);
  const [bodyEn, setEn] = useState(en);
  const { pending, msg, run } = useRun(locale);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => createTemplateVersion(bodyFr, bodyEn), t("Nouvelle version enregistrée (inactive).", "New version saved (inactive).")); }}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Field label="Français" htmlFor="tpl-fr"><Textarea id="tpl-fr" className="min-h-[32rem] font-mono text-xs" value={bodyFr} onChange={(e) => setFr(e.target.value)} /></Field>
        <Field label="English" htmlFor="tpl-en"><Textarea id="tpl-en" className="min-h-[32rem] font-mono text-xs" value={bodyEn} onChange={(e) => setEn(e.target.value)} /></Field>
      </div>
      <details className="text-xs text-silver">
        <summary className="cursor-pointer text-silver-2">{t("Variables disponibles", "Available variables")}</summary>
        <p className="mt-2 font-mono leading-relaxed">{AGREEMENT_VARIABLES.map((v) => `{{${v}}}`).join("  ")}</p>
      </details>
      <div className="flex items-center gap-3"><Button type="submit" size="sm" loading={pending}>{t("Enregistrer comme nouvelle version", "Save as new version")}</Button><Msg msg={msg} /></div>
    </form>
  );
}

export function TemplateActions({ id, active, reviewed, isOwner, locale }: { id: string; active: boolean; reviewed: boolean; isOwner: boolean; locale: Locale }) {
  const t = mk(locale);
  const { pending, msg, run } = useRun(locale);
  if (!isOwner) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!active && <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => run(() => activateTemplate(id), t("Activée.", "Activated."))}>{t("Activer", "Activate")}</Button>}
      {!reviewed && (
        <ConfirmAction
          label={t("Marquer comme révisé", "Mark as reviewed")}
          title={t("Confirmer la révision juridique", "Confirm legal review")}
          description={t("Confirmez qu'un juriste a révisé cette version exacte. La plateforme ne vérifie pas la conformité du contrat.", "Confirm that a lawyer reviewed this exact version. The platform does not check the agreement's compliance.")}
          reasonLabel={t("Juriste et date de la révision", "Lawyer and review date")}
          reasonMin={5}
          acknowledge={t("Je confirme que cette version a été révisée par un juriste.", "I confirm this version was reviewed by a lawyer.")}
          confirmLabel={t("Confirmer", "Confirm")}
          cancelLabel={t("Annuler", "Cancel")}
          errorMessages={errorText(locale)}
          action={(note) => markTemplateReviewed(id, note)}
        />
      )}
      <Msg msg={msg} />
    </div>
  );
}

export function MessageHandledButton({ id, locale }: { id: string; locale: Locale }) {
  const t = mk(locale);
  const { pending, run } = useRun(locale);
  return <Button type="button" size="sm" variant="ghost" loading={pending} onClick={() => run(() => markMessageHandled(id))}>{t("Marquer traité", "Mark handled")}</Button>;
}
