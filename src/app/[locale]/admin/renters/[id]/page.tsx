import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getAllSettings } from "@/lib/data/admin-settings";
import { formatDate, formatDateTime } from "@/lib/format";
import { allApproved, checkEligibility, docChecklist, requiredDocTypes, type DocType } from "@/lib/verification";
import { docLabels, docStatusLabels, docTone } from "@/lib/doc-labels";
import { reservationTone } from "@/lib/status-ui";
import type { ReservationStatus } from "@/lib/types";
import { AdminPage, Panel } from "@/components/admin/ui";
import { Badge, DefinitionList, Notice } from "@/components/ui/misc";
import { DocumentDecision, RenterDecisions, ViewDocumentButton } from "@/components/admin/document-review";
import { NotesBox } from "@/components/admin/notes";

export default async function RenterDetail({ params }: PageProps<"/[locale]/admin/renters/[id]">) {
  const { locale: l, id } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = tr(locale);
  const d = await getDictionary(locale);
  const db = createSupabaseAdmin()!;
  const { data: c } = await db.from("customers").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [settings, { data: docs }, { data: reservations }, { data: notes }, { data: auditRows }] = await Promise.all([
    getAllSettings(),
    db.from("renter_documents").select("*, document_reviews(id, from_status, to_status, notes, created_at, profiles:reviewer_id(full_name, email))").eq("customer_id", id).order("created_at", { ascending: false }),
    db.from("reservations").select("id, reference, status, pickup_at, return_at").eq("customer_id", id).order("pickup_at", { ascending: false }),
    db.from("internal_notes").select("id, body, created_at, profiles:author_id(full_name, email)").eq("entity_type", "customer").eq("entity_id", id).order("created_at", { ascending: false }),
    db.from("audit_logs").select("id, action, actor_email, created_at").eq("entity_type", "customer").eq("entity_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  const labels = docLabels(locale);
  const statusLabel = docStatusLabels(locale);
  const checklist = docChecklist(requiredDocTypes(settings), docs ?? []);
  const next = (reservations ?? []).filter((r) => new Date(r.return_at) > new Date()).at(-1);
  const issues = checkEligibility(settings, { dateOfBirth: c.date_of_birth, licenceIssuedOn: c.licence_issued_on, licenceExpiresOn: c.licence_expires_on, licenceCountry: c.licence_country }, next ? new Date(next.pickup_at) : new Date(), next ? new Date(next.return_at) : new Date());
  const issueText: Record<string, string> = {
    under_min_age: t(`Moins de ${settings.eligibility.minAge} ans`, `Under ${settings.eligibility.minAge}`),
    licence_too_recent: t(`Permis depuis moins de ${settings.eligibility.minLicenceYears} ans`, `Licence held less than ${settings.eligibility.minLicenceYears} years`),
    licence_expires_before_return: t("Le permis expire avant le retour", "Licence expires before return"),
    licence_country_not_accepted: t("Pays du permis non accepté", "Licence country not accepted"),
  };
  const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);

  return (
    <AdminPage
      title={c.full_name || c.email}
      description={<><Link href={`/${locale}/admin/renters`} className="hover:text-paper">← {t("Locataires", "Renters")}</Link> · {c.email}{c.phone ? ` · ${c.phone}` : ""}</>}
      actions={<Badge tone={c.verification_status === "approved" ? "ok" : c.verification_status === "rejected" ? "danger" : "warn"}>{d.account.verificationStatuses[c.verification_status as keyof typeof d.account.verificationStatuses]}</Badge>}
    >
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title={t("Décision", "Decision")}>
            {c.verification_notes && <Notice tone="warn" className="mb-4">{c.verification_notes}</Notice>}
            {issues.length > 0 && <Notice tone="danger" className="mb-4">{t("Admissibilité : ", "Eligibility: ")}{issues.map((i) => issueText[i]).join(" · ")}</Notice>}
            <RenterDecisions customerId={c.id} locale={locale} canApprove={allApproved(checklist)} />
            <ul className="mt-5 flex flex-wrap gap-2">
              {checklist.map((x) => <li key={x.type}><Badge tone={docTone(x.status)}>{labels[x.type]} · {statusLabel[x.status]}</Badge></li>)}
            </ul>
          </Panel>

          <Panel title={t("Documents", "Documents")}>
            {!docs?.length ? <p className="text-sm text-silver-2">{t("Aucun document soumis.", "No documents submitted.")}</p> : (
              <ul className="divide-y divide-line">
                {docs.map((doc) => {
                  const reviews = (doc.document_reviews ?? []) as { id: number; from_status: string | null; to_status: string; notes: string | null; created_at: string; profiles: unknown }[];
                  const expired = doc.status === "approved" && doc.expires_on && new Date(`${doc.expires_on}T23:59:59Z`) < new Date();
                  return (
                    <li key={doc.id} className="py-4 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm text-paper">{labels[doc.doc_type as DocType] ?? doc.doc_type}</p>
                          <p className="text-xs text-silver-2">{doc.file_name} · {Math.round(doc.size_bytes / 1024)} KB · {formatDateTime(doc.created_at, locale, "PP p")}{doc.expires_on ? ` · ${t("expire", "expires")} ${formatDate(doc.expires_on, locale)}` : ""}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={docTone(expired ? "expired" : doc.status)}>{statusLabel[expired ? "expired" : doc.status]}</Badge>
                          <ViewDocumentButton documentId={doc.id} locale={locale} />
                        </div>
                      </div>
                      {doc.rejection_reason && doc.status === "rejected" && <p className="mt-2 text-xs text-danger">{doc.rejection_reason}</p>}
                      {doc.status !== "approved" && doc.status !== "rejected" && (
                        <DocumentDecision documentId={doc.id} locale={locale} defaultExpiry={doc.expires_on ?? (doc.doc_type.startsWith("drivers_licence") ? c.licence_expires_on : null)} needsExpiry={doc.doc_type !== "other"} />
                      )}
                      {reviews.length > 0 && (
                        <details className="mt-2 text-xs text-silver">
                          <summary className="cursor-pointer text-silver-2">{t("Historique d'examen", "Review history")} ({reviews.length})</summary>
                          <ul className="mt-2 space-y-1">
                            {reviews.map((rv) => {
                              const who = one(rv.profiles as { full_name: string | null; email: string } | null);
                              return <li key={rv.id}>{formatDateTime(rv.created_at, locale, "PP p")} · {rv.from_status ?? "—"} → {rv.to_status} · {who?.full_name || who?.email}{rv.notes ? ` · ${rv.notes}` : ""}</li>;
                            })}
                          </ul>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title={t("Réservations", "Reservations")}>
            {!reservations?.length ? <p className="text-sm text-silver-2">{t("Aucune réservation.", "No reservations.")}</p> : (
              <ul className="divide-y divide-line text-sm">
                {reservations.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <Link href={`/${locale}/admin/reservations/${r.id}`} className="font-mono text-xs text-paper hover:underline">{r.reference}</Link>
                    <span className="text-xs text-silver">{formatDateTime(r.pickup_at, locale, "PP")} → {formatDateTime(r.return_at, locale, "PP")}</span>
                    <Badge tone={reservationTone[r.status as ReservationStatus]}>{d.account.statuses[r.status as ReservationStatus]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={t("Profil et permis", "Profile and licence")}>
            <DefinitionList items={[
              { term: t("Date de naissance", "Date of birth"), value: c.date_of_birth ? formatDate(c.date_of_birth, locale) : "—" },
              { term: t("Adresse", "Address"), value: [c.address_line, c.city, c.province, c.postal_code, c.country].filter(Boolean).join(", ") || "—" },
              { term: t("No de permis", "Licence number"), value: c.licence_number || "—" },
              { term: t("Émis par", "Issued by"), value: [c.licence_province, c.licence_country].filter(Boolean).join(", ") || "—" },
              { term: t("Délivré le", "Issued on"), value: c.licence_issued_on ? formatDate(c.licence_issued_on, locale) : "—" },
              { term: t("Expire le", "Expires on"), value: c.licence_expires_on ? formatDate(c.licence_expires_on, locale) : "—" },
              { term: t("Vérifié le", "Verified on"), value: c.verified_at ? formatDateTime(c.verified_at, locale, "PP p") : "—" },
            ]} />
          </Panel>
          <Panel title={t("Notes internes", "Internal notes")}>
            <NotesBox entityType="customer" entityId={c.id} locale={locale} notes={(notes ?? []).map((n) => { const a = one(n.profiles as unknown as { full_name: string | null; email: string } | null); return { id: n.id, body: n.body, meta: `${a?.full_name || a?.email || ""} · ${formatDateTime(n.created_at, locale, "PP p")}` }; })} />
          </Panel>
          <Panel title={t("Journal d'audit", "Audit log")}>
            {!auditRows?.length ? <p className="text-sm text-silver-2">—</p> : (
              <ul className="space-y-1.5 text-xs text-silver">{auditRows.map((a) => <li key={a.id}><span className="text-paper">{a.action}</span> · {a.actor_email} · {formatDateTime(a.created_at, locale, "PP p")}</li>)}</ul>
            )}
          </Panel>
        </div>
      </div>
    </AdminPage>
  );
}
