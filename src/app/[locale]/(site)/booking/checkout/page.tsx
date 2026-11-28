import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { hasLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getSettings } from "@/lib/data/settings";
import { getVehicleBySlug } from "@/lib/data/vehicles";
import { getSessionUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import { localToUtc, validateRentalDates } from "@/lib/availability";
import { dateErrorMessages } from "@/lib/booking-ui";
import { formatDateTime } from "@/lib/format";
import { integrations } from "@/lib/env";
import { CheckoutForm } from "@/components/booking/checkout-form";
import { Stepper } from "@/components/booking/stepper";
import { Notice, PageHeader } from "@/components/ui/misc";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { robots: { index: false } };

export default async function CheckoutPage({ params, searchParams }: PageProps<"/[locale]/booking/checkout">) {
  const { locale: l } = await params;
  if (!hasLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const q = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [d, settings, vehicle] = await Promise.all([getDictionary(locale), getSettings(), getVehicleBySlug(q("vehicle") || "bmw-m4-competition")]);
  if (!vehicle) notFound();

  const pickupAt = localToUtc(q("pickupDate"), q("pickupTime"));
  const returnAt = localToUtc(q("returnDate"), q("returnTime"));
  const errors = validateRentalDates(pickupAt, returnAt, settings.booking, vehicle.minDays);
  if (errors.length) redirect(`/${locale}/booking?vehicle=${vehicle.slug}`);

  const c = d.checkout;
  const header = <PageHeader eyebrow={d.nav.booking} title={c.title} intro={<><Stepper steps={d.booking.steps} current={2} /><p className="mt-6">{c.intro}</p></>} />;

  if (!settings.booking.bookingsEnabled || !integrations.supabase) {
    return (<>{header}<section className="container-luxe py-14"><Notice tone="warn">{d.search.bookingsClosed}</Notice><ButtonLink href={`/${locale}/contact`} variant="secondary" className="mt-6">{d.nav.contact}</ButtonLink></section></>);
  }

  const user = await getSessionUser();
  if (!user) {
    const next = `/${locale}/booking/checkout?${new URLSearchParams(sp as Record<string, string>).toString()}`;
    return (
      <>{header}
        <section className="container-luxe py-14">
          <p className="mb-6 text-silver">{c.signInPrompt}</p>
          <div className="flex flex-wrap gap-4">
            <ButtonLink href={`/${locale}/login?next=${encodeURIComponent(next)}`}>{d.auth.signIn}</ButtonLink>
            <ButtonLink href={`/${locale}/signup?next=${encodeURIComponent(next)}`} variant="secondary">{d.auth.signUp}</ButtonLink>
          </div>
        </section>
      </>
    );
  }

  const sb = (await createSupabaseServer())!;
  const { data: cu } = await sb.from("customers").select("*").maybeSingle();
  const s = (v: unknown) => (typeof v === "string" ? v : "");

  return (
    <>{header}
      <section className="container-luxe py-14 sm:py-20">
        <CheckoutForm
          locale={locale}
          vehicleSlug={vehicle.slug}
          dates={{ pickupDate: q("pickupDate"), pickupTime: q("pickupTime"), returnDate: q("returnDate"), returnTime: q("returnTime"), pickupIso: pickupAt!.toISOString(), returnIso: returnAt!.toISOString(), label: `${formatDateTime(pickupAt!, locale, "PPP p")} → ${formatDateTime(returnAt!, locale, "PPP p")}` }}
          rates={vehicle}
          taxes={settings.taxes.lines}
          addOns={settings.fees.addOns.filter((a) => a.enabled)}
          gracePeriodMinutes={settings.booking.gracePeriodMinutes}
          rules={{ requireDob: settings.eligibility.requireDateOfBirth, requireAddress: settings.eligibility.requireAddress, additionalDrivers: settings.eligibility.additionalDriversAllowed, minAge: settings.eligibility.minAge, minYears: settings.eligibility.minLicenceYears, countries: settings.eligibility.acceptedLicenceCountries }}
          prefill={{ fullName: s(cu?.full_name), phone: s(cu?.phone), dateOfBirth: s(cu?.date_of_birth), addressLine: s(cu?.address_line), city: s(cu?.city), province: s(cu?.province), postalCode: s(cu?.postal_code), licenceNumber: s(cu?.licence_number), licenceCountry: s(cu?.licence_country) || settings.eligibility.acceptedLicenceCountries[0] || "CA", licenceProvince: s(cu?.licence_province), licenceIssuedOn: s(cu?.licence_issued_on), licenceExpiresOn: s(cu?.licence_expires_on) }}
          t={c as never}
          breakdownLabels={d.booking}
          dateErrorMessages={dateErrorMessages(d, settings, vehicle.minDays)}
        />
      </section>
    </>
  );
}
