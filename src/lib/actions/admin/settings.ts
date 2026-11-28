"use server";

import { revalidatePath } from "next/cache";
import { runAction, staffContext, type ActionResult } from "@/lib/admin-guard";
import { audit } from "@/lib/audit";
import { getAllSettings } from "@/lib/data/admin-settings";
import { settingsSchema, settingsSections, type SettingsSection } from "@/lib/settings-schema";

const OWNER_ONLY: SettingsSection[] = ["taxes", "compliance"];

export async function saveSettings(section: SettingsSection, value: unknown): Promise<ActionResult> {
  return runAction(async () => {
    if (!settingsSections.includes(section)) return { ok: false, error: "invalid_section" };
    const { user, db } = await staffContext({ ownerOnly: OWNER_ONLY.includes(section) });
    const parsed = settingsSchema.shape[section].safeParse(value);
    if (!parsed.success) return { ok: false, error: `invalid:${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}` };
    const current = await getAllSettings();
    if (section === "booking") {
      const b = parsed.data as typeof current.booking;
      if (b.bookingsEnabled && !current.booking.bookingsEnabled && !(current.compliance.insuranceConfirmed && current.compliance.legalReviewCompleted)) return { ok: false, error: "compliance_incomplete" };
      if (b.minDays > b.maxDays || b.openingTime >= b.closingTime) return { ok: false, error: "invalid_range" };
    }
    const before = current[section] as Record<string, unknown>;
    const after = parsed.data as Record<string, unknown>;
    const changed = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    const { error } = await db.from("settings").upsert({ key: section, value: after, updated_at: new Date().toISOString(), updated_by: user.id });
    if (error) return { ok: false, error: "db_error" };
    // Private instructions are not copied into the audit trail, only the fact they changed.
    await audit(user, "settings.update", "settings", null, { section, changed, ...(section === "private" ? {} : { before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, after[k]])) }) });
    revalidatePath("/", "layout");
    return { ok: true };
  });
}
