import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireUser, isStaff } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { formatDateTime, formatMoney } from "@/lib/format";
import { signOut } from "@/lib/actions/auth";
import { reservationTone } from "@/lib/status-ui";
import type { ReservationStatus } from "@/lib/types";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button, ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { robots: { index: false } };

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, `/${locale}/account`);
  const d = await getDictionary(locale);
  const sb = (await createSupabaseServer())!;
  // RLS limits these queries to the signed-in customer's own rows.
  const [{ data: customer }, { data: reservations }] = await Promise.all([
    sb.from("customers").select("id, full_name, email, phone, verification_status").maybeSingle(),
    sb.from("reservations").select("id, reference, status, pickup_at, return_at, reservation_pricing(rental_total_cents, deposit_cents)").order("pickup_at", { ascending: false }),
  ]);
  const a = d.account;

  return (
    <>
      <PageHeader eyebrow={a.title} title={`${a.welcome}${customer?.full_name ? `, ${customer.full_name.split(" ")[0]}` : ""}`} />
      <section className="container-luxe grid gap-12 py-14 lg:grid-cols-[1fr_20rem]">
        <div>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-light">{a.reservations}</h2>
            <ButtonLink href={`/${locale}/booking`} size="sm">{a.bookNow}</ButtonLink>
          </div>
          {!reservations || reservations.length === 0 ? (
            <EmptyState title={a.noReservations} action={<ButtonLink href={`/${locale}/booking`} variant="secondary">{a.bookNow}</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {reservations.map((r) => {
                const p = Array.isArray(r.reservation_pricing) ? r.reservation_pricing[0] : r.reservation_pricing;
                const st = r.status as ReservationStatus;
                return (
                  <li key={r.id}>
                    <Link href={`/${locale}/account/reservations/${r.id}`} className="grid gap-2 py-5 transition-colors hover:bg-graphite/40 sm:grid-cols-[8rem_1fr_auto_auto] sm:items-center sm:gap-6 sm:px-3">
                      <span className="font-mono text-xs text-silver">{r.reference}</span>
                      <span className="text-sm text-paper">{formatDateTime(r.pickup_at, locale, "PP p")} → {formatDateTime(r.return_at, locale, "PP p")}</span>
                      <span className="text-sm tabular-nums text-paper">{p ? formatMoney(p.rental_total_cents, locale, { decimals: true }) : ""}</span>
                      <Badge tone={reservationTone[st]}>{a.statuses[st]}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <aside className="space-y-6">
          <div className="rounded-sm border border-line p-5 text-sm">
            <p className="eyebrow mb-3">{a.profile}</p>
            <p className="text-paper">{customer?.full_name ?? "—"}</p>
            <p className="text-silver">{customer?.email ?? user.email}</p>
            {customer?.phone && <p className="text-silver">{customer.phone}</p>}
            <p className="mt-4 text-xs text-silver-2">{a.verification}: <span className="text-paper">{a.verificationStatuses[(customer?.verification_status ?? "not_started") as keyof typeof a.verificationStatuses]}</span></p>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <Link href={`/${locale}/account/documents`} className="text-paper hover:text-gold">{a.documents}</Link>
            <Link href={`/${locale}/account/password`} className="text-silver hover:text-paper">{a.changePassword}</Link>
            <Link href={`/${locale}/contact`} className="text-silver hover:text-paper">{a.contact}</Link>
            {isStaff(user) && <Link href={`/${locale}/admin`} className="text-gold hover:text-paper">{d.nav.admin} →</Link>}
          </div>
          <form action={signOut}>
            <input type="hidden" name="locale" value={locale} />
            <Button type="submit" variant="secondary" size="sm">{a.signOut}</Button>
          </form>
        </aside>
      </section>
    </>
  );
}
