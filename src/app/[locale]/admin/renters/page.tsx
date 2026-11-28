import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { AdminPage, DataTable } from "@/components/admin/ui";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

const STATUSES = ["not_started", "pending", "more_info_requested", "approved", "rejected"] as const;
const tone = (s: string) => (s === "approved" ? "ok" : s === "rejected" ? "danger" : s === "pending" || s === "more_info_requested" ? "warn" : "neutral") as "ok" | "danger" | "warn" | "neutral";

export default async function RentersAdmin({ params, searchParams }: PageProps<"/[locale]/admin/renters">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const d = await getDictionary(locale);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase().slice(0, 80) : "";
  const status = typeof sp.status === "string" && (STATUSES as readonly string[]).includes(sp.status) ? sp.status : sp.status === "all" ? "" : sp.status === undefined ? "pending" : "";

  const db = createSupabaseAdmin()!;
  let query = db.from("customers").select("id, full_name, email, verification_status, created_at, renter_documents(status), reservations(id)").order("created_at", { ascending: false }).limit(500);
  if (status) query = query.eq("verification_status", status);
  const { data } = await query;
  const rows = (data ?? []).filter((c) => !q || c.email.toLowerCase().includes(q) || (c.full_name ?? "").toLowerCase().includes(q));

  return (
    <AdminPage title={t("Vérification des locataires", "Renter verification")} description={t("Les documents restent dans un stockage privé. Chaque consultation passe par un lien signé de 5 minutes et est journalisée.", "Documents stay in private storage. Each view uses a 5-minute signed link and is logged.")}>
      <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_16rem_auto]" role="search">
        <Input name="q" defaultValue={q} placeholder={t("Nom ou courriel", "Name or email")} aria-label={t("Rechercher", "Search")} />
        <Select name="status" defaultValue={status || "all"} aria-label={t("Statut", "Status")}>
          <option value="all">{t("Tous", "All")}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{d.account.verificationStatuses[s]}</option>)}
        </Select>
        <Button type="submit" variant="secondary">{t("Filtrer", "Filter")}</Button>
      </form>
      <DataTable head={[t("Locataire", "Renter"), t("Documents à examiner", "Documents to review"), t("Réservations", "Reservations"), t("Inscrit", "Joined"), t("Statut", "Status")]} empty={!rows.length ? <EmptyState title={t("Aucun locataire.", "No renters.")} /> : undefined}>
        {rows.map((c) => {
          const docs = (c.renter_documents ?? []) as { status: string }[];
          const toReview = docs.filter((x) => x.status === "submitted" || x.status === "under_review").length;
          return (
            <tr key={c.id} className="hover:bg-graphite/40">
              <td><Link href={`/${locale}/admin/renters/${c.id}`} className="text-paper underline-offset-4 hover:underline">{c.full_name || "—"}</Link><span className="block text-xs text-silver">{c.email}</span></td>
              <td data-label={t("À examiner", "To review")}>{toReview > 0 ? <Badge tone="warn">{toReview}</Badge> : <span className="text-silver-2">0</span>}<span className="ml-2 text-xs text-silver-2">/ {docs.length}</span></td>
              <td data-label={t("Réservations", "Reservations")}>{(c.reservations ?? []).length}</td>
              <td data-label={t("Inscrit", "Joined")} className="text-xs">{formatDateTime(c.created_at, locale, "PP")}</td>
              <td data-label={t("Statut", "Status")}><Badge tone={tone(c.verification_status)}>{d.account.verificationStatuses[c.verification_status as keyof typeof d.account.verificationStatuses]}</Badge></td>
            </tr>
          );
        })}
      </DataTable>
    </AdminPage>
  );
}
