import Link from "next/link";
import { notFound } from "next/navigation";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { fr as frLocale, enCA } from "date-fns/locale";
import { hasLocale, TIMEZONE, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/tr";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { calendarRange, overlapsDay, ymd, type CalView } from "@/lib/calendar";
import { BLOCKING_STATUSES, type ReservationStatus } from "@/lib/types";
import { AdminPage } from "@/components/admin/ui";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui/button";

const tone: Partial<Record<ReservationStatus, string>> = {
  confirmed: "border-ok/50 bg-ok/10 text-ok",
  active: "border-gold/60 bg-gold/15 text-gold",
  pending_payment: "border-warn/50 bg-warn/10 text-warn",
  pending_approval: "border-warn/40 bg-warn/5 text-warn",
  pending_verification: "border-line bg-graphite-2 text-silver",
  requested: "border-line bg-graphite-2 text-silver",
  completed: "border-line bg-transparent text-silver-2",
  disputed: "border-danger/50 bg-danger/10 text-danger",
};

export default async function CalendarPage({ params, searchParams }: PageProps<"/[locale]/admin/calendar">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireStaff(locale);
  const t = tr(locale);
  const d = await getDictionary(locale);
  const sp = await searchParams;
  const view: CalView = sp.view === "week" || sp.view === "day" ? sp.view : "month";
  const anchor = typeof sp.date === "string" ? sp.date : ymd(new Date());
  const range = calendarRange(view, anchor);
  const dfLocale = locale === "fr" ? frLocale : enCA;

  const db = createSupabaseAdmin()!;
  const [{ data: res }, { data: blocks }, { data: vehicles }] = await Promise.all([
    db.from("reservations").select("id, reference, status, pickup_at, return_at, vehicle_id, customers(full_name)").in("status", [...BLOCKING_STATUSES, "completed", "disputed"]).lt("pickup_at", range.end.toISOString()).gt("return_at", range.start.toISOString()).order("pickup_at"),
    db.from("maintenance_blocks").select("id, starts_at, ends_at, kind, reason, vehicle_id").lt("starts_at", range.end.toISOString()).gt("ends_at", range.start.toISOString()),
    db.from("vehicles").select("id, model"),
  ]);
  const vName = (id: string) => (vehicles ?? []).find((v) => v.id === id)?.model ?? "";
  const multiVehicle = (vehicles ?? []).length > 1;

  type Item = { key: string; href?: string; label: string; cls: string; start: Date; end: Date };
  const items: Item[] = [
    ...(res ?? []).map((r) => ({
      key: r.id,
      href: `/${locale}/admin/reservations/${r.id}`,
      label: `${r.reference} · ${((Array.isArray(r.customers) ? r.customers[0] : r.customers) as { full_name: string | null } | null)?.full_name ?? ""}${multiVehicle ? ` · ${vName(r.vehicle_id)}` : ""}`,
      cls: tone[r.status as ReservationStatus] ?? "border-line text-silver",
      start: new Date(r.pickup_at),
      end: new Date(r.return_at),
    })),
    ...(blocks ?? []).map((b) => ({ key: b.id, href: `/${locale}/admin/fleet/${b.vehicle_id}`, label: `${b.kind === "maintenance" ? t("Entretien", "Maintenance") : t("Indisponible", "Unavailable")}${b.reason ? ` · ${b.reason}` : ""}`, cls: "border-silver/30 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(167,171,179,0.08)_4px,rgba(167,171,179,0.08)_8px)] text-silver", start: new Date(b.starts_at), end: new Date(b.ends_at) })),
  ];
  const href = (v: CalView, date: Date | string) => `/${locale}/admin/calendar?view=${v}&date=${typeof date === "string" ? date : ymd(date)}`;
  const today = ymd(new Date());
  const title = view === "month" ? format(new TZDate(`${anchor}T12:00:00`, TIMEZONE), "LLLL yyyy", { locale: dfLocale }) : view === "week" ? `${format(range.days[0], "d MMM", { locale: dfLocale })} – ${format(range.days[6], "d MMM yyyy", { locale: dfLocale })}` : format(range.days[0], "PPPP", { locale: dfLocale });
  const hm = (x: Date) => format(new TZDate(x, TIMEZONE), "HH:mm");

  return (
    <AdminPage title={t("Calendrier", "Calendar")} actions={
      <div className="flex flex-wrap items-center gap-2">
        {(["month", "week", "day"] as const).map((v) => <Link key={v} href={href(v, anchor)} aria-current={view === v ? "page" : undefined} className={buttonClass(view === v ? "light" : "ghost", "sm")}>{v === "month" ? t("Mois", "Month") : v === "week" ? t("Semaine", "Week") : t("Jour", "Day")}</Link>)}
      </div>
    }>
      <div className="mb-5 flex items-center justify-between gap-4">
        <Link href={href(view, range.prev)} className={buttonClass("secondary", "sm")} aria-label={t("Précédent", "Previous")}>←</Link>
        <h2 className="text-xl font-light capitalize">{title}</h2>
        <div className="flex gap-2">
          <Link href={href(view, today)} className={buttonClass("ghost", "sm")}>{t("Aujourd'hui", "Today")}</Link>
          <Link href={href(view, range.next)} className={buttonClass("secondary", "sm")} aria-label={t("Suivant", "Next")}>→</Link>
        </div>
      </div>

      {view === "month" ? (
        <div className="overflow-x-auto">
          <div className="grid min-w-[44rem] grid-cols-7 gap-px overflow-hidden rounded-sm border border-line bg-line">
            {range.days.slice(0, 7).map((day) => <div key={`h${ymd(day)}`} className="bg-graphite px-2 py-2 text-[11px] uppercase tracking-wider text-silver-2">{format(day, "EEE", { locale: dfLocale })}</div>)}
            {range.days.map((day) => {
              const inMonth = day.getMonth() === range.month;
              const dayItems = items.filter((it) => overlapsDay(it.start, it.end, day));
              return (
                <div key={ymd(day)} className={cn("min-h-28 bg-ink p-1.5", !inMonth && "bg-ink-2 opacity-50")}>
                  <Link href={href("day", day)} className={cn("mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums", ymd(day) === today ? "bg-gold text-ink" : "text-silver hover:text-paper")}>{format(day, "d")}</Link>
                  <ul className="space-y-1">
                    {dayItems.slice(0, 3).map((it) => (
                      <li key={it.key}><Link href={it.href ?? "#"} className={cn("block truncate rounded-sm border px-1.5 py-0.5 text-[11px]", it.cls)} title={it.label}>{it.label}</Link></li>
                    ))}
                    {dayItems.length > 3 && <li className="text-[11px] text-silver-2">+{dayItems.length - 3}</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={cn("grid gap-3", view === "week" ? "md:grid-cols-7" : "")}>
          {range.days.map((day) => {
            const dayItems = items.filter((it) => overlapsDay(it.start, it.end, day));
            return (
              <section key={ymd(day)} className="min-h-40 rounded-sm border border-line p-3" aria-label={format(day, "PPPP", { locale: dfLocale })}>
                <h3 className={cn("mb-3 text-xs uppercase tracking-wider", ymd(day) === today ? "text-gold" : "text-silver")}>{format(day, view === "week" ? "EEE d" : "PPPP", { locale: dfLocale })}</h3>
                {dayItems.length === 0 ? <p className="text-xs text-silver-2">{t("Libre", "Free")}</p> : (
                  <ul className="space-y-2">
                    {dayItems.map((it) => {
                      const startsToday = ymd(it.start) === ymd(day);
                      const endsToday = ymd(it.end) === ymd(day);
                      return (
                        <li key={it.key}>
                          <Link href={it.href ?? "#"} className={cn("block rounded-sm border px-2 py-1.5 text-xs", it.cls)}>
                            <span className="block truncate">{it.label}</span>
                            <span className="block text-[10px] opacity-80">{startsToday ? `${t("Départ", "Pickup")} ${hm(it.start)}` : ""}{startsToday && endsToday ? " · " : ""}{endsToday ? `${t("Retour", "Return")} ${hm(it.end)}` : ""}{!startsToday && !endsToday ? t("Toute la journée", "All day") : ""}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      <ul className="mt-6 flex flex-wrap gap-4 text-xs text-silver">
        {(["confirmed", "active", "pending_payment", "pending_approval", "pending_verification"] as ReservationStatus[]).map((s) => <li key={s} className="flex items-center gap-2"><span className={cn("inline-block size-3 rounded-sm border", tone[s])} />{d.account.statuses[s]}</li>)}
        <li className="flex items-center gap-2"><span className="inline-block size-3 rounded-sm border border-silver/30" />{t("Entretien / indisponible", "Maintenance / unavailable")}</li>
      </ul>
    </AdminPage>
  );
}
