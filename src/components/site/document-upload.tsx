"use client";

import { useActionState, useRef } from "react";
import { uploadRenterDocument, type UploadResult } from "@/lib/actions/documents";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

export function DocumentUpload({ docType, reservationId, locale, label }: { docType: string; reservationId?: string; locale: Locale; label: string }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: UploadResult | null, fd: FormData) => {
    const res = await uploadRenterDocument(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, null);
  const errors: Record<string, string> = {
    rate_limited: t("Trop de téléversements. Réessayez plus tard.", "Too many uploads. Please try again later."),
    no_file: t("Choisissez un fichier.", "Choose a file."),
    too_large: t("Le fichier dépasse 15 Mo.", "The file is larger than 15 MB."),
    bad_type: t("Formats acceptés : JPG, PNG, WEBP, HEIC ou PDF.", "Accepted formats: JPG, PNG, WEBP, HEIC or PDF."),
    not_configured: t("Le stockage n'est pas encore configuré.", "Storage is not configured yet."),
  };
  return (
    <form ref={formRef} action={action} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
      <input type="hidden" name="doc_type" value={docType} />
      {reservationId && <input type="hidden" name="reservation_id" value={reservationId} />}
      <label className="sr-only" htmlFor={`file-${docType}`}>{label}</label>
      <input
        id={`file-${docType}`}
        name="file"
        type="file"
        required
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        className="block w-full text-sm text-silver file:mr-4 file:rounded-sm file:border file:border-line file:bg-graphite file:px-4 file:py-2 file:text-xs file:uppercase file:tracking-[0.14em] file:text-paper hover:file:border-gold"
      />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("Téléverser", "Upload")}</Button>
      {state && !state.ok && <Notice tone="danger" className="sm:ml-2">{errors[state.error] ?? t("Le téléversement a échoué.", "Upload failed.")}</Notice>}
      {state?.ok && <Notice tone="ok" className="sm:ml-2">{t("Reçu. Nous l'examinerons.", "Received. We will review it.")}</Notice>}
    </form>
  );
}
