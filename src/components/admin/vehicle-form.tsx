"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { saveVehicle } from "@/lib/actions/admin/fleet";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { Panel } from "./ui";
import type { Vehicle } from "@/lib/types";
import { centsToInput } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";

type Bi = { fr: string; en: string };

export function VehicleForm({ vehicle, locale }: { vehicle: Vehicle | null; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const router = useRouter();
  const [specs, setSpecs] = useState<{ label: Bi; value: Bi }[]>(vehicle?.specs ?? []);
  const [features, setFeatures] = useState<Bi[]>(vehicle?.features ?? []);
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveVehicle>> | null, fd: FormData) => {
    const res = await saveVehicle(prev, fd);
    if (res.ok && !vehicle && res.data) router.push(`/${locale}/admin/fleet/${res.data.id}`);
    return res;
  }, null);
  const v = vehicle;
  const errorText = state && !state.ok ? ({ slug_taken: t("Ce slug est déjà utilisé.", "That slug is already used."), invalid_money: t("Vérifiez les montants.", "Check the amounts."), forbidden: t("Accès refusé.", "Access denied.") }[state.error] ?? `${t("Erreur", "Error")}: ${state.error}`) : null;

  return (
    <form action={action} className="space-y-6">
      {v && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="specs" value={JSON.stringify(specs.filter((s) => s.label.fr || s.label.en))} />
      <input type="hidden" name="features" value={JSON.stringify(features.filter((f) => f.fr || f.en))} />
      {state?.ok && <Notice tone="ok">{t("Enregistré.", "Saved.")}</Notice>}
      {errorText && <Notice tone="danger">{errorText}</Notice>}

      <Panel title={t("Identité", "Identity")}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("Marque", "Make")} htmlFor="make"><Input id="make" name="make" defaultValue={v?.make ?? "BMW"} required /></Field>
          <Field label={t("Modèle", "Model")} htmlFor="model"><Input id="model" name="model" defaultValue={v?.model ?? ""} required /></Field>
          <Field label={t("Version", "Trim")} htmlFor="trim"><Input id="trim" name="trim" defaultValue={v?.trim ?? ""} /></Field>
          <Field label={t("Année", "Year")} htmlFor="year"><Input id="year" name="year" type="number" min={1990} max={2100} defaultValue={v?.year ?? ""} /></Field>
          <Field label={t("Places", "Seats")} htmlFor="seats"><Input id="seats" name="seats" type="number" min={1} max={9} defaultValue={v?.seats ?? ""} /></Field>
          <Field label="Slug (URL)" htmlFor="slug" hint="bmw-m4-competition"><Input id="slug" name="slug" pattern="[a-z0-9-]{3,80}" defaultValue={v?.slug ?? ""} required /></Field>
          <Field label={t("Transmission (FR)", "Transmission (FR)")} htmlFor="transmission_fr"><Input id="transmission_fr" name="transmission_fr" defaultValue={v?.transmission.fr ?? ""} /></Field>
          <Field label={t("Transmission (EN)", "Transmission (EN)")} htmlFor="transmission_en"><Input id="transmission_en" name="transmission_en" defaultValue={v?.transmission.en ?? ""} /></Field>
          <div />
          <Field label={t("Carburant (FR)", "Fuel (FR)")} htmlFor="fuel_type_fr"><Input id="fuel_type_fr" name="fuel_type_fr" defaultValue={v?.fuelType.fr ?? ""} /></Field>
          <Field label={t("Carburant (EN)", "Fuel (EN)")} htmlFor="fuel_type_en"><Input id="fuel_type_en" name="fuel_type_en" defaultValue={v?.fuelType.en ?? ""} /></Field>
        </div>
      </Panel>

      <Panel title={t("Tarifs et règles", "Pricing and rules")}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("Tarif journalier ($ CAD)", "Daily rate (CAD $)")} htmlFor="daily_rate"><Input id="daily_rate" name="daily_rate" inputMode="decimal" defaultValue={centsToInput(v?.dailyRateCents ?? 45000)} required /></Field>
          <Field label={t("Tarif hebdomadaire (7 jours)", "Weekly rate (7 days)")} htmlFor="weekly_rate" hint={t("Vide = non offert", "Empty = not offered")}><Input id="weekly_rate" name="weekly_rate" inputMode="decimal" defaultValue={centsToInput(v?.weeklyRateCents)} /></Field>
          <Field label={t("Tarif mensuel (30 jours)", "Monthly rate (30 days)")} htmlFor="monthly_rate" hint={t("Vide = non offert", "Empty = not offered")}><Input id="monthly_rate" name="monthly_rate" inputMode="decimal" defaultValue={centsToInput(v?.monthlyRateCents)} /></Field>
          <Field label={t("Dépôt de garantie ($)", "Security deposit ($)")} htmlFor="deposit"><Input id="deposit" name="deposit" inputMode="decimal" defaultValue={centsToInput(v?.depositCents ?? 400000)} required /></Field>
          <Field label={t("Km inclus par jour", "Km included per day")} htmlFor="mileage_km_per_day"><Input id="mileage_km_per_day" name="mileage_km_per_day" type="number" min={0} defaultValue={v?.mileageAllowanceKmPerDay ?? ""} /></Field>
          <Field label={t("Durée minimale (jours)", "Minimum days")} htmlFor="min_days"><Input id="min_days" name="min_days" type="number" min={1} defaultValue={v?.minDays ?? 1} required /></Field>
          <Field label={t("Statut", "Status")} htmlFor="status">
            <Select id="status" name="status" defaultValue={v?.status ?? "available"}>
              <option value="available">{t("Disponible", "Available")}</option>
              <option value="reserved">{t("Réservé", "Reserved")}</option>
              <option value="rented">{t("En location", "Rented")}</option>
              <option value="maintenance">{t("Entretien", "Maintenance")}</option>
              <option value="unavailable">{t("Non disponible", "Unavailable")}</option>
            </Select>
          </Field>
          <div className="flex items-end pb-3"><Checkbox name="is_published" defaultChecked={v?.isPublished ?? false} label={t("Publié sur le site", "Published on the site")} /></div>
        </div>
      </Panel>

      <Panel title={t("Textes", "Copy")}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Accroche (FR)", "Headline (FR)")} htmlFor="headline_fr"><Input id="headline_fr" name="headline_fr" defaultValue={v?.headline.fr ?? ""} /></Field>
          <Field label={t("Accroche (EN)", "Headline (EN)")} htmlFor="headline_en"><Input id="headline_en" name="headline_en" defaultValue={v?.headline.en ?? ""} /></Field>
          <Field label="Description (FR)" htmlFor="description_fr" hint={t("Markdown simple : ## titres, - listes, **gras**", "Simple Markdown: ## headings, - lists, **bold**")}><Textarea id="description_fr" name="description_fr" rows={8} defaultValue={v?.description.fr ?? ""} /></Field>
          <Field label="Description (EN)" htmlFor="description_en"><Textarea id="description_en" name="description_en" rows={8} defaultValue={v?.description.en ?? ""} /></Field>
        </div>
      </Panel>

      <Panel title={t("Fiche technique", "Specifications")} actions={<Button type="button" variant="ghost" size="sm" onClick={() => setSpecs((s) => [...s, { label: { fr: "", en: "" }, value: { fr: "", en: "" } }])}><Plus className="size-3.5" /> {t("Ajouter", "Add")}</Button>}>
        <p className="mb-4 text-xs text-silver">{t("N'inscrivez que des données vérifiées pour cette voiture précise.", "Only enter verified data for this specific car.")}</p>
        <div className="space-y-3">
          {specs.map((s, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              {(["label.fr", "label.en", "value.fr", "value.en"] as const).map((k) => {
                const [a, b] = k.split(".") as ["label" | "value", "fr" | "en"];
                return <Input key={k} aria-label={k} placeholder={k} value={s[a][b]} onChange={(e) => setSpecs((all) => all.map((x, j) => (j === i ? { ...x, [a]: { ...x[a], [b]: e.target.value } } : x)))} />;
              })}
              <Button type="button" variant="ghost" size="sm" aria-label={t("Retirer", "Remove")} onClick={() => setSpecs((all) => all.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          {specs.length === 0 && <p className="text-sm text-silver-2">{t("Aucune donnée.", "No specifications yet.")}</p>}
        </div>
      </Panel>

      <Panel title={t("Caractéristiques", "Features")} actions={<Button type="button" variant="ghost" size="sm" onClick={() => setFeatures((f) => [...f, { fr: "", en: "" }])}><Plus className="size-3.5" /> {t("Ajouter", "Add")}</Button>}>
        <div className="space-y-3">
          {features.map((f, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input aria-label="FR" placeholder="FR" value={f.fr} onChange={(e) => setFeatures((all) => all.map((x, j) => (j === i ? { ...x, fr: e.target.value } : x)))} />
              <Input aria-label="EN" placeholder="EN" value={f.en} onChange={(e) => setFeatures((all) => all.map((x, j) => (j === i ? { ...x, en: e.target.value } : x)))} />
              <Button type="button" variant="ghost" size="sm" aria-label={t("Retirer", "Remove")} onClick={() => setFeatures((all) => all.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          {features.length === 0 && <p className="text-sm text-silver-2">{t("Aucune caractéristique.", "No features yet.")}</p>}
        </div>
      </Panel>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-ink/90 px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
        <Button type="submit" loading={pending}>{t("Enregistrer", "Save")}</Button>
      </div>
    </form>
  );
}
