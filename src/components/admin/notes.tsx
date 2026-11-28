"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addInternalNote } from "@/lib/actions/admin/reservations";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import type { Locale } from "@/lib/i18n/config";

export function NotesBox({ entityType, entityId, notes, locale }: { entityType: "reservation" | "customer" | "incident" | "vehicle" | "document"; entityId: string; notes: { id: string; body: string; meta: string }[]; locale: Locale }) {
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  return (
    <div className="space-y-4">
      {notes.length === 0 ? <p className="text-sm text-silver-2">{t("Aucune note interne.", "No internal notes.")}</p> : (
        <ul className="space-y-3">{notes.map((n) => <li key={n.id} className="border-l border-line pl-3 text-sm"><p className="whitespace-pre-wrap text-paper">{n.body}</p><p className="mt-1 text-xs text-silver-2">{n.meta}</p></li>)}</ul>
      )}
      <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} aria-label={t("Nouvelle note", "New note")} placeholder={t("Note interne (jamais visible par le locataire)", "Internal note (never shown to the renter)")} />
      <Button type="button" size="sm" variant="secondary" loading={pending} disabled={!body.trim()} onClick={() => start(async () => { await addInternalNote(entityType, entityId, body); setBody(""); router.refresh(); })}>{t("Ajouter", "Add note")}</Button>
    </div>
  );
}
