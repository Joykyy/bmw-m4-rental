"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { requestReservation, type ReservationRequestResult } from "@/lib/actions/reservations";
import { calculatePricing, type RateCard } from "@/lib/pricing";
import type { AddOn, TaxLine } from "@/lib/settings-schema";
import type { Locale } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { PriceBreakdown, type BreakdownLabels } from "./price-breakdown";

type Dict = Record<string, unknown> & { errors: Record<string, string>; eligibility: Record<string, string> };

interface Props {
  locale: Locale;
  vehicleSlug: string;
  dates: { pickupDate: string; pickupTime: string; returnDate: string; returnTime: string; pickupIso: string; returnIso: string; label: string };
  rates: RateCard;
  taxes: TaxLine[];
  addOns: AddOn[];
  gracePeriodMinutes: number;
  rules: { requireDob: boolean; requireAddress: boolean; additionalDrivers: boolean; minAge: number; minYears: number; countries: string[] };
  prefill: { fullName: string; phone: string; dateOfBirth: string; addressLine: string; city: string; province: string; postalCode: string; licenceNumber: string; licenceCountry: string; licenceProvince: string; licenceIssuedOn: string; licenceExpiresOn: string };
  t: Dict;
  breakdownLabels: BreakdownLabels;
  dateErrorMessages: Record<string, string>;
}

const COUNTRIES: Record<string, { fr: string; en: string }> = { CA: { fr: "Canada", en: "Canada" }, US: { fr: "États-Unis", en: "United States" } };

export function CheckoutForm(p: Props) {
  const t = p.t as unknown as Record<string, string> & { errors: Record<string, string>; eligibility: Record<string, string> };
  const router = useRouter();
  const [form, setForm] = useState(p.prefill);
  const [selected, setSelected] = useState<string[]>([]);
  const [drivers, setDrivers] = useState<{ name: string; licenceNumber: string }[]>([]);
  const [notes, setNotes] = useState("");
  const [accepts, setAccepts] = useState({ acceptRequirements: false, acceptAccuracy: false, acceptPrivacy: false });
  const [result, setResult] = useState<ReservationRequestResult | null>(null);
  const [pending, start] = useTransition();

  const pricing = useMemo(
    () =>
      calculatePricing({
        pickupAt: new Date(p.dates.pickupIso),
        returnAt: new Date(p.dates.returnIso),
        rates: p.rates,
        gracePeriodMinutes: p.gracePeriodMinutes,
        addOns: p.addOns.filter((a) => selected.includes(a.code)).map((addOn) => ({ addOn })),
        taxes: p.taxes,
      }),
    [p, selected],
  );

  const bad = new Set(result && !result.ok ? result.fields ?? [] : []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const err = (k: string) => (bad.has(k) ? t.errors.invalid : null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await requestReservation({
        locale: p.locale,
        vehicleSlug: p.vehicleSlug,
        pickupDate: p.dates.pickupDate, pickupTime: p.dates.pickupTime, returnDate: p.dates.returnDate, returnTime: p.dates.returnTime,
        addOns: selected,
        ...form,
        additionalDrivers: drivers,
        notes,
        acceptRequirements: accepts.acceptRequirements as true,
        acceptAccuracy: accepts.acceptAccuracy as true,
        acceptPrivacy: accepts.acceptPrivacy as true,
      });
      setResult(res);
      if (res.ok) router.push(`/${p.locale}/booking/confirmation?id=${res.reservationId}`);
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-10">
        {result && !result.ok && (
          <Notice tone="danger">
            <p>{t.errors[result.error] ?? t.errors.server}</p>
            {result.dateErrors?.map((e) => <p key={e}>{p.dateErrorMessages[e]}</p>)}
            {result.eligibility?.map((e) => <p key={e}>{t.eligibility[e].replace("{age}", String(p.rules.minAge)).replace("{years}", String(p.rules.minYears))}</p>)}
          </Notice>
        )}

        {p.addOns.length > 0 && (
          <fieldset>
            <legend className="mb-4 text-xl font-light">{t.addOns}</legend>
            <div className="space-y-3">
              {p.addOns.map((a) => (
                <Checkbox key={a.code} checked={selected.includes(a.code)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, a.code] : s.filter((x) => x !== a.code)))} label={`${a.label[p.locale]} · ${(a.priceCents / 100).toLocaleString(p.locale === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD" })} ${a.per === "day" ? (p.locale === "fr" ? "/ jour" : "/ day") : ""}`} />
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-5">
          <legend className="mb-4 text-xl font-light">{t.driver}</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t.fullName} htmlFor="fullName" error={err("fullName")}><Input id="fullName" value={form.fullName} onChange={set("fullName")} autoComplete="name" required aria-invalid={bad.has("fullName")} /></Field>
            <Field label={t.phone} htmlFor="phone" error={err("phone")}><Input id="phone" type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" required aria-invalid={bad.has("phone")} /></Field>
            {p.rules.requireDob && <Field label={t.dob} htmlFor="dob" error={err("dateOfBirth")}><Input id="dob" type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} autoComplete="bday" required aria-invalid={bad.has("dateOfBirth")} /></Field>}
          </div>
          {p.rules.requireAddress && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t.address} htmlFor="addressLine" error={err("addressLine")} className="sm:col-span-2"><Input id="addressLine" value={form.addressLine} onChange={set("addressLine")} autoComplete="street-address" required aria-invalid={bad.has("addressLine")} /></Field>
              <Field label={t.city} htmlFor="city"><Input id="city" value={form.city} onChange={set("city")} autoComplete="address-level2" required /></Field>
              <Field label={t.province} htmlFor="province"><Input id="province" value={form.province} onChange={set("province")} autoComplete="address-level1" /></Field>
              <Field label={t.postal} htmlFor="postalCode"><Input id="postalCode" value={form.postalCode} onChange={set("postalCode")} autoComplete="postal-code" required /></Field>
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="mb-1 text-xl font-light">{t.licence}</legend>
          <p className="text-xs text-silver-2">{t.sensitive}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t.licenceNumber} htmlFor="licenceNumber" error={err("licenceNumber")}><Input id="licenceNumber" value={form.licenceNumber} onChange={set("licenceNumber")} autoComplete="off" required aria-invalid={bad.has("licenceNumber")} /></Field>
            <Field label={t.licenceCountry} htmlFor="licenceCountry" error={err("licenceCountry")}>
              <Select id="licenceCountry" value={form.licenceCountry} onChange={set("licenceCountry")} required>
                {p.rules.countries.map((c) => <option key={c} value={c}>{COUNTRIES[c]?.[p.locale] ?? c}</option>)}
              </Select>
            </Field>
            <Field label={t.licenceProvince} htmlFor="licenceProvince"><Input id="licenceProvince" value={form.licenceProvince} onChange={set("licenceProvince")} /></Field>
            <Field label={t.licenceIssued} htmlFor="licenceIssuedOn" error={err("licenceIssuedOn")}><Input id="licenceIssuedOn" type="date" value={form.licenceIssuedOn} onChange={set("licenceIssuedOn")} required aria-invalid={bad.has("licenceIssuedOn")} /></Field>
            <Field label={t.licenceExpiry} htmlFor="licenceExpiresOn" error={err("licenceExpiresOn")}><Input id="licenceExpiresOn" type="date" value={form.licenceExpiresOn} onChange={set("licenceExpiresOn")} required aria-invalid={bad.has("licenceExpiresOn")} /></Field>
          </div>
        </fieldset>

        {p.rules.additionalDrivers && (
          <fieldset className="space-y-4">
            <legend className="mb-2 text-xl font-light">{t.additionalDrivers}</legend>
            {drivers.map((dr, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Field label={t.driverName} htmlFor={`dn${i}`}><Input id={`dn${i}`} value={dr.name} onChange={(e) => setDrivers((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></Field>
                <Field label={t.licenceNumber} htmlFor={`dl${i}`}><Input id={`dl${i}`} value={dr.licenceNumber} onChange={(e) => setDrivers((all) => all.map((x, j) => (j === i ? { ...x, licenceNumber: e.target.value } : x)))} /></Field>
                <Button type="button" variant="ghost" onClick={() => setDrivers((all) => all.filter((_, j) => j !== i))} aria-label={t.remove}><Trash2 className="size-4" /></Button>
              </div>
            ))}
            {drivers.length < 3 && <Button type="button" variant="secondary" size="sm" onClick={() => setDrivers((d) => [...d, { name: "", licenceNumber: "" }])}><Plus className="size-3.5" /> {t.addDriver}</Button>}
          </fieldset>
        )}

        <Field label={t.notes} htmlFor="notes"><Textarea id="notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></Field>

        <div className="space-y-3 border-t border-line pt-8">
          <Checkbox checked={accepts.acceptRequirements} onChange={(e) => setAccepts((a) => ({ ...a, acceptRequirements: e.target.checked }))} label={<>{t.acceptRequirements} <Link href={`/${p.locale}/requirements`} target="_blank" className="text-paper underline underline-offset-4">↗</Link></>} />
          <Checkbox checked={accepts.acceptAccuracy} onChange={(e) => setAccepts((a) => ({ ...a, acceptAccuracy: e.target.checked }))} label={t.acceptAccuracy} />
          <Checkbox checked={accepts.acceptPrivacy} onChange={(e) => setAccepts((a) => ({ ...a, acceptPrivacy: e.target.checked }))} label={<>{t.acceptPrivacy} <Link href={`/${p.locale}/privacy`} target="_blank" className="text-paper underline underline-offset-4">↗</Link></>} />
        </div>
        <Button type="submit" size="lg" loading={pending} disabled={!accepts.acceptAccuracy || !accepts.acceptPrivacy || !accepts.acceptRequirements} className="w-full sm:w-auto">
          {pending ? t.submitting : t.submit}
        </Button>
        <p className="text-xs leading-relaxed text-silver-2">{t.nothingCharged}</p>
      </div>

      <aside className="lg:sticky lg:top-28 lg:self-start">
        <div className="rounded-sm border border-line bg-graphite/60 p-6">
          <p className="eyebrow mb-2">{t.dates}</p>
          <p className="mb-1 text-sm text-paper">{p.dates.label}</p>
          <Link href={`/${p.locale}/booking?vehicle=${p.vehicleSlug}`} className="text-xs text-silver underline underline-offset-4 hover:text-paper">{t.change}</Link>
          <PriceBreakdown pricing={pricing} locale={p.locale} labels={p.breakdownLabels} className="mt-6" />
        </div>
      </aside>
    </form>
  );
}
