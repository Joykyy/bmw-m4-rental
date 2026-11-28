"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { directUpload } from "@/lib/direct-upload";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

export function uploadErrors(locale: Locale): Record<string, string> {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  return {
    rate_limited: t("Trop de téléversements. Réessayez plus tard.", "Too many uploads. Please try again later."),
    no_file: t("Choisissez un fichier.", "Choose a file."),
    too_large: t("Le fichier est trop volumineux.", "The file is too large."),
    too_many: t("Trop de fichiers à la fois.", "Too many files at once."),
    bad_type: t("Format refusé. Formats acceptés : JPG, PNG, WEBP, HEIC ou PDF.", "Format refused. Accepted formats: JPG, PNG, WEBP, HEIC or PDF."),
    not_configured: t("Le stockage n'est pas encore configuré.", "Storage is not configured yet."),
    locked: t("Cette inspection est verrouillée.", "This inspection is locked."),
  };
}

export function DocumentUpload({ docType, reservationId, locale, label }: { docType: string; reservationId?: string; locale: Locale; label: string }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [state, setState] = useState<{ ok: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form ref={ref} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center" onSubmit={(e) => {
      e.preventDefault();
      const file = (new FormData(e.currentTarget).get("file") as File | null);
      start(async () => {
        const res = await directUpload("renter_document", { docType, reservationId }, file && file.size ? [file] : []);
        setState(res.ok ? { ok: true } : { ok: false, error: res.error });
        if (res.ok) { ref.current?.reset(); router.refresh(); }
      });
    }}>
      <label className="sr-only" htmlFor={`file-${docType}`}>{label}</label>
      <input id={`file-${docType}`} name="file" type="file" required accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        className="block w-full text-sm text-silver file:mr-4 file:rounded-sm file:border file:border-line file:bg-graphite file:px-4 file:py-2 file:text-xs file:uppercase file:tracking-[0.14em] file:text-paper hover:file:border-gold" />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("Téléverser", "Upload")}</Button>
      {state && !state.ok && <Notice tone="danger" className="sm:ml-2">{uploadErrors(locale)[state.error ?? ""] ?? t("Le téléversement a échoué.", "Upload failed.")}</Notice>}
      {state?.ok && <Notice tone="ok" className="sm:ml-2">{t("Reçu. Nous l'examinerons.", "Received. We will review it.")}</Notice>}
    </form>
  );
}
