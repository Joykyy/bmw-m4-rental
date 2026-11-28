"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { directUpload } from "@/lib/direct-upload";
import { uploadErrors } from "@/components/site/document-upload";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { deleteVehicleImage, moveVehicleImage } from "@/lib/actions/admin/fleet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { VehicleImage } from "@/lib/types";
import type { Locale } from "@/lib/i18n/config";

export function VehicleMedia({ vehicleId, images, locale }: { vehicleId: string; images: VehicleImage[]; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const router = useRouter();
  const [state, setState] = useState<{ ok: boolean; error?: string } | null>(null);
  const [pending, startUpload] = useTransition();
  const [busy, start] = useTransition();
  return (
    <div className="space-y-6">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {images.map((img, i) => (
          <li key={img.id} className="overflow-hidden rounded-sm border border-line">
            <div className="relative aspect-[4/3] bg-graphite"><Image src={img.url} alt={img.alt[locale] || ""} fill sizes="400px" className="object-cover" /></div>
            <div className="flex items-center justify-between gap-2 p-2 text-xs text-silver">
              <span>{i + 1}. {img.category}</span>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={busy || i === 0} aria-label={t("Monter", "Move up")} onClick={() => start(async () => { await moveVehicleImage(img.id, -1); })}><ArrowUp className="size-4" /></Button>
                <Button type="button" variant="ghost" size="sm" disabled={busy || i === images.length - 1} aria-label={t("Descendre", "Move down")} onClick={() => start(async () => { await moveVehicleImage(img.id, 1); })}><ArrowDown className="size-4" /></Button>
                <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={t("Supprimer", "Delete")} onClick={() => { if (confirm(t("Supprimer cette photo?", "Delete this photo?"))) start(async () => { await deleteVehicleImage(img.id); }); }}><Trash2 className="size-4" /></Button>
              </span>
            </div>
          </li>
        ))}
      </ul>
      {images.length === 0 && <p className="text-sm text-silver-2">{t("Aucune photo. La première photo sert d'image principale.", "No photos yet. The first photo is used as the main image.")}</p>}
      <form className="grid gap-4 rounded-sm border border-dashed border-line p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
        startUpload(async () => {
          const res = await directUpload("vehicle_image", { vehicleId }, files, { category: String(fd.get("category")), altFr: String(fd.get("alt_fr") || ""), altEn: String(fd.get("alt_en") || "") });
          setState(res.ok ? { ok: true } : { ok: false, error: res.error });
          if (res.ok) { form.reset(); router.refresh(); }
        });
      }}>
        <Field label={t("Photo (JPG, PNG, WebP, max 15 Mo)", "Photo (JPG, PNG, WebP, max 15 MB)")} htmlFor="file" className="lg:col-span-2"><Input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" multiple required className="pt-2.5" /></Field>
        <Field label={t("Catégorie", "Category")} htmlFor="category">
          <Select id="category" name="category">{["exterior", "interior", "dashboard", "seats", "wheels", "rear", "front", "side", "performance", "other"].map((c) => <option key={c} value={c}>{c}</option>)}</Select>
        </Field>
        <Field label={t("Texte alternatif (FR)", "Alt text (FR)")} htmlFor="alt_fr"><Input id="alt_fr" name="alt_fr" /></Field>
        <Field label={t("Texte alternatif (EN)", "Alt text (EN)")} htmlFor="alt_en"><Input id="alt_en" name="alt_en" /></Field>
        <Button type="submit" loading={pending}>{t("Téléverser", "Upload")}</Button>
        {state && !state.ok && <Notice tone="danger" className="sm:col-span-2">{uploadErrors(locale)[state.error ?? ""] ?? state.error}</Notice>}
        {state?.ok && <Notice tone="ok" className="sm:col-span-2">{t("Photo ajoutée.", "Photo added.")}</Notice>}
      </form>
    </div>
  );
}
