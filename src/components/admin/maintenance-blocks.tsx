"use client";

import { useActionState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { addMaintenanceBlock, deleteMaintenanceBlock } from "@/lib/actions/admin/fleet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

export interface Block { id: string; startsLabel: string; endsLabel: string; kind: string; reason: string | null }

export function MaintenanceBlocks({ vehicleId, blocks, locale }: { vehicleId: string; blocks: Block[]; locale: Locale }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const [state, action, pending] = useActionState(addMaintenanceBlock, null);
  const [busy, start] = useTransition();
  return (
    <div className="space-y-5">
      {blocks.length === 0 ? (
        <p className="text-sm text-silver-2">{t("Aucune période bloquée à venir.", "No upcoming blocked periods.")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-sm border border-line">
          {blocks.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <span><span className="text-paper">{b.startsLabel} → {b.endsLabel}</span> <span className="text-silver">· {b.kind}{b.reason ? ` · ${b.reason}` : ""}</span></span>
              <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={t("Supprimer", "Delete")} onClick={() => { if (confirm(t("Supprimer cette période?", "Delete this block?"))) start(async () => { await deleteMaintenanceBlock(b.id); }); }}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <input type="hidden" name="vehicle_id" value={vehicleId} />
        <Field label={t("Début", "Start")} htmlFor="start_date"><Input id="start_date" name="start_date" type="date" required /></Field>
        <Field label={t("Heure", "Time")} htmlFor="start_time"><Input id="start_time" name="start_time" type="time" defaultValue="00:00" /></Field>
        <Field label={t("Fin", "End")} htmlFor="end_date"><Input id="end_date" name="end_date" type="date" required /></Field>
        <Field label={t("Heure", "Time")} htmlFor="end_time"><Input id="end_time" name="end_time" type="time" defaultValue="23:59" /></Field>
        <Field label={t("Type", "Type")} htmlFor="kind"><Select id="kind" name="kind"><option value="maintenance">{t("Entretien", "Maintenance")}</option><option value="unavailable">{t("Non disponible", "Unavailable")}</option></Select></Field>
        <Field label={t("Raison", "Reason")} htmlFor="reason"><Input id="reason" name="reason" /></Field>
        <Button type="submit" loading={pending} className="lg:col-span-1">{t("Bloquer", "Block dates")}</Button>
        {state && !state.ok && <Notice tone="danger" className="sm:col-span-2 lg:col-span-5">{state.error === "overlap" ? t("Chevauche une réservation ou une autre période.", "Overlaps a reservation or another block.") : state.error}</Notice>}
      </form>
    </div>
  );
}
