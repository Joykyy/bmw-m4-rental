"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { checkAvailability, type AvailabilityResult } from "@/lib/actions/availability";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { PriceBreakdown, type BreakdownLabels } from "./price-breakdown";
import type { Locale } from "@/lib/i18n/config";
import type { DateRuleError } from "@/lib/availability";
import { cn } from "@/lib/cn";

export interface SearchLabels {
  title: string;
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  submit: string;
  checking: string;
  available: string;
  unavailable: string;
  continue: string;
  bookingsClosed: string;
  notConfigured: string;
  error: string;
}

interface Props {
  locale: Locale;
  vehicleSlug: string;
  labels: SearchLabels;
  errorMessages: Record<DateRuleError | "unavailable", string>;
  breakdownLabels: BreakdownLabels;
  timeOptions: string[];
  todayLocal: string;
  layout?: "bar" | "stacked";
  initial?: { pickupDate?: string; pickupTime?: string; returnDate?: string; returnTime?: string };
  /** Where "continue" goes; receives the query string. */
  continueHref?: string;
}

export function AvailabilitySearch({ locale, vehicleSlug, labels, errorMessages, breakdownLabels, timeOptions, todayLocal, layout = "bar", initial, continueHref }: Props) {
  const [form, setForm] = useState({
    pickupDate: initial?.pickupDate ?? "",
    pickupTime: initial?.pickupTime ?? timeOptions[Math.min(1, timeOptions.length - 1)] ?? "10:00",
    returnDate: initial?.returnDate ?? "",
    returnTime: initial?.returnTime ?? timeOptions[Math.min(1, timeOptions.length - 1)] ?? "10:00",
  });
  const [result, setResult] = useState<AvailabilityResult | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setResult(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => setResult(await checkAvailability({ vehicleSlug, ...form })));
  };

  const query = new URLSearchParams({ vehicle: vehicleSlug, ...form }).toString();
  const nextHref = `${continueHref ?? `/${locale}/booking/checkout`}?${query}`;
  const bar = layout === "bar";

  return (
    <div>
      <form onSubmit={submit} noValidate className={cn("grid gap-4", bar ? "sm:grid-cols-2 lg:grid-cols-[1fr_0.7fr_1fr_0.7fr_auto] lg:items-end" : "sm:grid-cols-2")}>
        <div>
          <Label htmlFor="pickupDate">{labels.pickupDate}</Label>
          <Input id="pickupDate" type="date" required min={todayLocal} value={form.pickupDate} onChange={set("pickupDate")} />
        </div>
        <div>
          <Label htmlFor="pickupTime">{labels.pickupTime}</Label>
          <Select id="pickupTime" value={form.pickupTime} onChange={set("pickupTime")}>
            {timeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="returnDate">{labels.returnDate}</Label>
          <Input id="returnDate" type="date" required min={form.pickupDate || todayLocal} value={form.returnDate} onChange={set("returnDate")} />
        </div>
        <div>
          <Label htmlFor="returnTime">{labels.returnTime}</Label>
          <Select id="returnTime" value={form.returnTime} onChange={set("returnTime")}>
            {timeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </div>
        <Button type="submit" size="md" loading={pending} className={cn("h-11", bar ? "sm:col-span-2 lg:col-span-1" : "sm:col-span-2")}>
          {pending ? labels.checking : labels.submit}
        </Button>
      </form>

      <div aria-live="polite" className="mt-5">
        {result?.status === "invalid" && (
          <ul className="space-y-1 text-sm text-danger" role="alert">
            {result.errors.map((e) => <li key={e}>{errorMessages[e]}</li>)}
          </ul>
        )}
        {result?.status === "unavailable" && <p className="text-sm text-danger" role="alert">{labels.unavailable}</p>}
        {(result?.status === "error" || result?.status === "rate_limited") && <p className="text-sm text-danger" role="alert">{labels.error}</p>}
        {result && "pricing" in result && (
          <div className="animate-fade-up grid gap-6 rounded-sm border border-line bg-graphite/70 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              {result.status === "available" && <p className="mb-4 text-sm text-ok">{labels.available}</p>}
              {result.status === "closed" && <p className="mb-4 text-sm text-warn">{labels.bookingsClosed}</p>}
              {result.status === "not_configured" && <p className="mb-4 text-sm text-warn">{labels.notConfigured}</p>}
              <PriceBreakdown pricing={result.pricing} locale={locale} labels={breakdownLabels} />
            </div>
            {result.status === "available" ? (
              <Link href={nextHref} className={buttonClass("primary", "lg")}>{labels.continue}</Link>
            ) : (
              <Link href={`/${locale}/contact`} className={buttonClass("secondary", "lg")}>{locale === "fr" ? "Nous joindre" : "Contact us"}</Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
