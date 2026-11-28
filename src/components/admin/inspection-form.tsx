"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeInspection, saveInspection, startInspection } from "@/lib/actions/admin/inspections";
import { directUpload } from "@/lib/direct-upload";
import { uploadErrors } from "@/components/site/document-upload";
import { INSPECTION_AREAS, MIN_INSPECTION_PHOTOS, type Condition } from "@/lib/inspection";
import type { Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { cn } from "@/lib/cn";

const mk = (locale: Locale) => (fr: string, en: string) => (locale === "fr" ? fr : en);

function errText(locale: Locale): Record<string, string> {
  const t = mk(locale);
  return {
    invalid_status: t("Statut de réservation incompatible.", "Reservation status does not allow this."),
    pickup_not_completed: t("Terminez d'abord l'inspection de départ.", "Complete the pickup inspection first."),
    locked: t("Inspection terminée : elle ne peut plus être modifiée.", "Inspection completed: it can no longer be edited."),
    odometer_fuel_required: t("Indiquez le kilométrage et le carburant, puis enregistrez.", "Enter odometer and fuel, then save."),
    items_unchecked: t("Chaque élément doit être vérifié (enregistrez d'abord).", "Every item must be checked (save first)."),
    photos_required: t(`Au moins ${MIN_INSPECTION_PHOTOS} photos sont requises.`, `At least ${MIN_INSPECTION_PHOTOS} photos are required.`),
    ack_required: t("Nom du locataire, ou raison de son absence (10 caractères minimum).", "Renter's name, or why they are absent (at least 10 characters)."),
    some_rejected: t("Certains fichiers ont été refusés (images seulement, 15 Mo max).", "Some files were rejected (images only, 15 MB max)."),
    bad_type: t("Fichiers refusés (images seulement, 15 Mo max).", "Files rejected (images only, 15 MB max)."),
  };
}

export function StartInspectionButton({ reservationId, kind, locale }: { reservationId: string; kind: "pickup" | "return"; locale: Locale }) {
  const t = mk(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <Button type="button" loading={pending} onClick={() => start(async () => { const r = await startInspection(reservationId, kind); if (r.ok) router.refresh(); else setError(r.error); })}>{t("Commencer l'inspection", "Start inspection")}</Button>
      {error && <Notice tone="danger">{errText(locale)[error] ?? error}</Notice>}
    </div>
  );
}

type Item = { area: string; condition: Condition; notes: string | null };

export function InspectionForm({ inspectionId, locale, initial, locked, previous }: {
  inspectionId: string;
  locale: Locale;
  initial: { odometer_km: number | null; fuel_eighths: number | null; notes: string | null; items: Item[] };
  locked: boolean;
  previous?: Record<string, Condition>;
}) {
  const t = mk(locale);
  const router = useRouter();
  const [odo, setOdo] = useState(initial.odometer_km?.toString() ?? "");
  const [fuel, setFuel] = useState(initial.fuel_eighths?.toString() ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [items, setItems] = useState<Item[]>(initial.items);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const cond: { v: Condition; l: string }[] = [
    { v: "ok", l: t("OK", "OK") },
    { v: "minor_wear", l: t("Usure", "Wear") },
    { v: "damage", l: t("Dommage", "Damage") },
  ];
  const groups: { key: string; label: string }[] = [
    { key: "exterior", label: t("Extérieur", "Exterior") },
    { key: "wheels", label: t("Roues et pneus", "Wheels and tires") },
    { key: "interior", label: t("Intérieur", "Interior") },
    { key: "items", label: t("Éléments", "Items") },
  ];
  const setItem = (area: string, patch: Partial<Item>) => setItems((prev) => prev.map((i) => (i.area === area ? { ...i, ...patch } : i)));
  const unchecked = items.filter((i) => i.condition === "not_checked").length;

  return (
    <form onSubmit={(e) => { e.preventDefault(); start(async () => {
      const res = await saveInspection(inspectionId, { odometer_km: odo === "" ? null : Number(odo), fuel_eighths: fuel === "" ? null : Number(fuel), notes: notes || null, items });
      setMsg(res.ok ? { ok: true, text: t("Enregistré.", "Saved.") } : { ok: false, text: errText(locale)[res.error] ?? res.error });
      if (res.ok) router.refresh();
    }); }}>
      <fieldset disabled={locked} className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("Odomètre (km)", "Odometer (km)")} htmlFor="odo"><Input id="odo" type="number" min={0} inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value)} /></Field>
          <Field label={t("Carburant (huitièmes)", "Fuel (eighths)")} htmlFor="fuel">
            <Select id="fuel" value={fuel} onChange={(e) => setFuel(e.target.value)}>
              <option value="">—</option>
              {Array.from({ length: 9 }, (_, i) => <option key={i} value={i}>{i}/8{i === 8 ? t(" (plein)", " (full)") : ""}</option>)}
            </Select>
          </Field>
          <div className="flex items-end gap-2 pb-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setItems((prev) => prev.map((i) => (i.condition === "not_checked" ? { ...i, condition: "ok" } : i)))}>{t("Marquer le reste OK", "Mark the rest OK")}</Button>
          </div>
        </div>
        {groups.map((g) => (
          <div key={g.key}>
            <h3 className="eyebrow mb-3">{g.label}</h3>
            <div className="divide-y divide-line rounded-sm border border-line">
              {INSPECTION_AREAS.filter((a) => a.group === g.key).map((a) => {
                const it = items.find((i) => i.area === a.key)!;
                const prev = previous?.[a.key];
                return (
                  <div key={a.key} className="grid gap-3 px-4 py-3 md:grid-cols-[12rem_auto_1fr] md:items-center">
                    <span className="text-sm text-paper">{a.label[locale === "fr" ? 0 : 1]}{prev && prev !== "not_checked" && <span className="ml-2 text-xs text-silver-2">({t("départ", "pickup")} : {cond.find((c) => c.v === prev)?.l})</span>}</span>
                    <div role="radiogroup" aria-label={a.label[locale === "fr" ? 0 : 1]} className="flex gap-1">
                      {cond.map((c) => (
                        <button key={c.v} type="button" role="radio" aria-checked={it.condition === c.v} onClick={() => setItem(a.key, { condition: c.v })}
                          className={cn("rounded-sm border px-3 py-1.5 text-xs", it.condition === c.v ? (c.v === "damage" ? "border-danger bg-danger/10 text-danger" : c.v === "minor_wear" ? "border-warn bg-warn/10 text-warn" : "border-ok bg-ok/10 text-ok") : "border-line text-silver hover:text-paper")}>
                          {c.l}
                        </button>
                      ))}
                    </div>
                    <Input aria-label={t("Notes", "Notes")} placeholder={t("Notes (emplacement, taille)", "Notes (location, size)")} value={it.notes ?? ""} onChange={(e) => setItem(a.key, { notes: e.target.value })} className="h-9" />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <Field label={t("Notes générales", "General notes")} htmlFor="ins-notes"><Textarea id="ins-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </fieldset>
      {!locked && (
        <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-4 border-t border-line bg-ink/95 py-4 backdrop-blur">
          <Button type="submit" loading={pending}>{t("Enregistrer", "Save")}</Button>
          <span className="text-xs text-silver">{unchecked > 0 ? t(`${unchecked} élément(s) à vérifier`, `${unchecked} item(s) to check`) : t("Tous les éléments sont vérifiés.", "All items checked.")}</span>
          {msg && <Notice tone={msg.ok ? "ok" : "danger"}>{msg.text}</Notice>}
        </div>
      )}
    </form>
  );
}

export function InspectionPhotoUpload({ inspectionId, locale }: { inspectionId: string; locale: Locale }) {
  const t = mk(locale);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      start(async () => {
        const res = await directUpload("inspection_photo", { inspectionId }, files, { area: String(fd.get("area") || "") || undefined });
        if (!res.ok) setError(res.error);
        else { setError(res.rejected ? "some_rejected" : null); form.reset(); }
        router.refresh();
      });
    }}>
      <div>
        <Label htmlFor="ins-files">{t("Photos (plusieurs à la fois)", "Photos (several at once)")}</Label>
        <input id="ins-files" name="files" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic" className="block w-full text-sm text-silver file:mr-4 file:rounded-sm file:border file:border-line file:bg-graphite file:px-4 file:py-2 file:text-xs file:uppercase file:tracking-[0.14em] file:text-paper" />
      </div>
      <Field label={t("Zone (facultatif)", "Area (optional)")} htmlFor="ins-area">
        <Select id="ins-area" name="area" defaultValue="">
          <option value="">—</option>
          {INSPECTION_AREAS.map((a) => <option key={a.key} value={a.key}>{a.label[locale === "fr" ? 0 : 1]}</option>)}
        </Select>
      </Field>
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("Téléverser", "Upload")}</Button>
      {error && <Notice tone="danger" className="sm:col-span-3">{errText(locale)[error] ?? uploadErrors(locale)[error] ?? error}</Notice>}
    </form>
  );
}

export function CompleteInspection({ inspectionId, locale, kind }: { inspectionId: string; locale: Locale; kind: "pickup" | "return" }) {
  const t = mk(locale);
  const router = useRouter();
  const [name, setName] = useState("");
  const [absent, setAbsent] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <p className="text-sm text-silver">{kind === "pickup"
        ? t("Revoyez l'inspection avec le locataire. En tapant son nom, il confirme avoir vu l'état du véhicule noté ci-dessus.", "Review the inspection with the renter. By typing their name, they confirm they saw the vehicle condition recorded above.")
        : t("Revoyez l'inspection avec le locataire. Sa confirmation porte sur ce qui a été constaté, pas sur une responsabilité.", "Review the inspection with the renter. Their confirmation covers what was observed, not liability.")}</p>
      {!absent ? (
        <Field label={t("Nom du locataire (tapé par le locataire)", "Renter's name (typed by the renter)")} htmlFor="ack-name"><Input id="ack-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
      ) : (
        <Field label={t("Pourquoi le locataire est absent", "Why the renter is absent")} htmlFor="ack-absent"><Textarea id="ack-absent" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      )}
      <button type="button" className="text-xs text-silver underline underline-offset-4" onClick={() => setAbsent(!absent)}>{absent ? t("Le locataire est présent", "The renter is present") : t("Le locataire est absent", "The renter is absent")}</button>
      {error && <Notice tone="danger">{errText(locale)[error] ?? error}</Notice>}
      <div><Button type="button" loading={pending} onClick={() => start(async () => {
        const r = await completeInspection(inspectionId, absent ? { renterAbsentReason: reason } : { renterName: name });
        if (r.ok) router.refresh(); else setError(r.error);
      })}>{t("Terminer et verrouiller", "Complete and lock")}</Button></div>
    </div>
  );
}
