"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { saveSettings } from "@/lib/actions/admin/settings";
import type { FieldSpec, SectionSpec } from "@/lib/settings-fields";
import type { Locale } from "@/lib/i18n/config";
import { centsToInput, parseMoneyToCents } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Label, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";

type Obj = Record<string, unknown>;

function FieldInput({ spec, value, onChange, locale, idPrefix }: { spec: FieldSpec; value: unknown; onChange: (v: unknown) => void; locale: Locale; idPrefix: string }) {
  const l = (p: [string, string]) => (locale === "fr" ? p[0] : p[1]);
  const id = `${idPrefix}-${spec.key}`;
  const help = spec.help ? l(spec.help) : undefined;
  switch (spec.type) {
    case "boolean":
      return <div><Checkbox checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} label={l(spec.label)} />{help && <p className="mt-1 pl-7 text-xs text-silver-2">{help}</p>}</div>;
    case "number":
      return <Field label={l(spec.label)} htmlFor={id} hint={help}><Input id={id} type="number" step={spec.step ?? 1} value={value == null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} /></Field>;
    case "money":
      return <MoneyInput id={id} label={l(spec.label)} hint={help} value={value as number | undefined} onChange={onChange} />;
    case "time":
      return <Field label={l(spec.label)} htmlFor={id} hint={help}><Input id={id} type="time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} /></Field>;
    case "textarea":
      return <Field label={l(spec.label)} htmlFor={id} hint={help}><Textarea id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} /></Field>;
    case "list":
      return <ListInput id={id} label={l(spec.label)} hint={help} value={(value as string[]) ?? []} onChange={onChange} />;
    case "bilingual":
    case "bilingualText": {
      const v = (value as { fr: string; en: string }) ?? { fr: "", en: "" };
      const C = spec.type === "bilingual" ? Input : Textarea;
      return (
        <div className="sm:col-span-2">
          <Label>{l(spec.label)}</Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <C aria-label={`${l(spec.label)} (FR)`} placeholder="Français" value={v.fr} onChange={(e) => onChange({ ...v, fr: e.target.value })} />
            <C aria-label={`${l(spec.label)} (EN)`} placeholder="English" value={v.en} onChange={(e) => onChange({ ...v, en: e.target.value })} />
          </div>
          {help && <p className="mt-1.5 text-xs text-silver-2">{help}</p>}
        </div>
      );
    }
    case "rows": {
      const rows = (value as Obj[]) ?? [];
      return (
        <div className="space-y-4 sm:col-span-2">
          <Label>{l(spec.label)}</Label>
          {rows.map((row, i) => (
            <div key={i} className="grid gap-4 rounded-sm border border-line p-4 sm:grid-cols-2">
              {spec.fields!.map((f) => (
                <FieldInput key={f.key} spec={f} value={row[f.key]} locale={locale} idPrefix={`${id}-${i}`} onChange={(v) => onChange(rows.map((r, j) => (j === i ? { ...r, [f.key]: v } : r)))} />
              ))}
              <div className="sm:col-span-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="mr-2 size-3.5" aria-hidden />{locale === "fr" ? "Retirer" : "Remove"}</Button>
              </div>
            </div>
          ))}
          <Button type="button" size="sm" variant="secondary" onClick={() => onChange([...rows, { ...(spec.newRow ?? {}) }])}><Plus className="mr-2 size-3.5" aria-hidden />{locale === "fr" ? "Ajouter" : "Add"}</Button>
        </div>
      );
    }
    default:
      return <Field label={l(spec.label)} htmlFor={id} hint={help}><Input id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} /></Field>;
  }
}

function MoneyInput({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: number | undefined; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(centsToInput(value));
  return (
    <Field label={`${label} ($)`} htmlFor={id} hint={hint}>
      <Input id={id} inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); onChange(parseMoneyToCents(e.target.value) ?? undefined); }} />
    </Field>
  );
}

function ListInput({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: string[]; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(value.join(", "));
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input id={id} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)); }} />
    </Field>
  );
}

export function SettingsForm({ section, initial, locale, readOnly }: { section: SectionSpec; initial: Obj; locale: Locale; readOnly?: boolean }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const router = useRouter();
  const [value, setValue] = useState<Obj>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const errors: Record<string, string> = {
    compliance_incomplete: t("Confirmez d'abord l'assurance et la révision juridique (section Conformité).", "Confirm insurance and legal review first (Compliance section)."),
    invalid_range: t("Vérifiez les durées minimale/maximale et les heures d'ouverture.", "Check minimum/maximum length and opening hours."),
    owner_only: t("Réservé au propriétaire.", "Owner only."),
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveSettings(section.key, value);
          if (res.ok) { setMsg({ ok: true, text: t("Enregistré.", "Saved.") }); router.refresh(); }
          else setMsg({ ok: false, text: errors[res.error] ?? (res.error.startsWith("invalid:") ? t(`Valeurs invalides : ${res.error.slice(8)}`, `Invalid values: ${res.error.slice(8)}`) : res.error) });
        });
      }}
    >
      <fieldset disabled={readOnly} className="grid gap-5 sm:grid-cols-2">
        {section.fields.map((f) => (
          <FieldInput key={f.key} spec={f} value={value[f.key]} locale={locale} idPrefix={section.key} onChange={(v) => setValue((prev) => ({ ...prev, [f.key]: v }))} />
        ))}
      </fieldset>
      <div className="mt-6 flex items-center gap-4">
        {!readOnly && <Button type="submit" loading={pending}>{t("Enregistrer", "Save")}</Button>}
        {readOnly && <p className="text-xs text-silver-2">{t("Seul le propriétaire peut modifier cette section.", "Only the owner can edit this section.")}</p>}
        {msg && <Notice tone={msg.ok ? "ok" : "danger"}>{msg.text}</Notice>}
      </div>
    </form>
  );
}
