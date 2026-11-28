import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { t } from "@/lib/i18n/interpolate";
import { Stepper } from "@/components/booking/stepper";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { robots: { index: false } };

/** Shows only what the database says. A "received" request is not a confirmed booking. */
export default async function ConfirmationPage({ params, searchParams }: PageProps<"/[locale]/booking/confirmation">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  await requireUser(locale);
  const { id } = await searchParams;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sb = (await createSupabaseServer())!;
  const { data: r } = await sb.from("reservations").select("id, reference, status").eq("id", id).maybeSingle();
  if (!r) notFound();
  const d = await getDictionary(locale);
  const c = d.confirmation;
  return (
    <section className="container-luxe max-w-3xl pt-36 pb-24">
      <Stepper steps={d.booking.steps} current={3} />
      <CheckCircle2 className="mt-14 size-10 text-gold" strokeWidth={1} aria-hidden />
      <h1 className="mt-6 text-4xl font-light sm:text-5xl">{c.title}</h1>
      <p className="mt-5 text-lg text-silver">{t(c.body, { ref: r.reference })}</p>
      <h2 className="mt-14 text-xl font-light">{c.next}</h2>
      <ol className="mt-6 space-y-4">
        {c.steps.map((s, i) => (
          <li key={i} className="flex gap-4 text-sm text-silver">
            <span className="font-display tabular-nums text-gold">{String(i + 1).padStart(2, "0")}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className="mt-12 flex flex-wrap gap-4">
        <ButtonLink href={`/${locale}/account/documents?reservation=${r.id}`}>{c.upload}</ButtonLink>
        <ButtonLink href={`/${locale}/account/reservations/${r.id}`} variant="secondary">{c.view}</ButtonLink>
      </div>
    </section>
  );
}
