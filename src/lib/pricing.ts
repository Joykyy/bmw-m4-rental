import type { AddOn, Settings, TaxLine } from "./settings-schema";

/**
 * Pure pricing engine. Everything is integer cents (CAD). The security deposit
 * is reported separately and is never added to the rental total.
 */

export interface RateCard {
  dailyRateCents: number;
  weeklyRateCents: number | null;
  monthlyRateCents: number | null;
  depositCents: number;
}

export interface PricingInput {
  pickupAt: Date;
  returnAt: Date;
  rates: RateCard;
  gracePeriodMinutes: number;
  addOns?: { addOn: AddOn; quantity?: number }[];
  discount?: { label: string; amountCents: number } | null;
  taxes: TaxLine[];
}

export interface PriceLine {
  code: string;
  label: { fr: string; en: string };
  quantity: number;
  unitCents: number;
  amountCents: number;
}

export interface TaxResult {
  code: string;
  label: { fr: string; en: string };
  ratePercent?: number;
  perDayCents?: number;
  baseCents: number;
  amountCents: number;
  confirmed: boolean;
}

export interface PricingBreakdown {
  billableDays: number;
  rentalLines: PriceLine[];
  rentalSubtotalCents: number;
  serviceLines: PriceLine[];
  servicesSubtotalCents: number;
  discountCents: number;
  discountLabel: string | null;
  taxableSubtotalCents: number;
  taxes: TaxResult[];
  taxTotalCents: number;
  /** What the renter pays for the rental (captured payment). */
  rentalTotalCents: number;
  /** Card authorization hold, separate from the rental total. */
  depositCents: number;
  /** Shown for clarity only: rental payment + deposit hold placed on the card. */
  totalCardRequirementCents: number;
  allTaxesConfirmed: boolean;
}

const MINUTES_PER_DAY = 24 * 60;

/** 24-hour billing periods; an extra day is billed once the grace period is exceeded. */
export function billableDays(pickupAt: Date, returnAt: Date, gracePeriodMinutes: number): number {
  const minutes = Math.round((returnAt.getTime() - pickupAt.getTime()) / 60000);
  if (minutes <= 0) return 0;
  const full = Math.floor(minutes / MINUTES_PER_DAY);
  const remainder = minutes % MINUTES_PER_DAY;
  const days = full + (remainder > gracePeriodMinutes ? 1 : 0);
  return Math.max(1, days);
}

/**
 * Applies monthly (30-day) and weekly (7-day) rates when set, then daily for the
 * remainder. Never charges more than the plain daily total.
 */
export function rentalLines(days: number, rates: RateCard): PriceLine[] {
  const lines: PriceLine[] = [];
  let remaining = days;
  if (rates.monthlyRateCents && remaining >= 30) {
    const months = Math.floor(remaining / 30);
    lines.push({ code: "MONTHLY", label: { fr: "Tarif mensuel (30 jours)", en: "Monthly rate (30 days)" }, quantity: months, unitCents: rates.monthlyRateCents, amountCents: months * rates.monthlyRateCents });
    remaining -= months * 30;
  }
  if (rates.weeklyRateCents && remaining >= 7) {
    const weeks = Math.floor(remaining / 7);
    lines.push({ code: "WEEKLY", label: { fr: "Tarif hebdomadaire (7 jours)", en: "Weekly rate (7 days)" }, quantity: weeks, unitCents: rates.weeklyRateCents, amountCents: weeks * rates.weeklyRateCents });
    remaining -= weeks * 7;
  }
  if (remaining > 0) {
    lines.push({ code: "DAILY", label: { fr: "Tarif journalier", en: "Daily rate" }, quantity: remaining, unitCents: rates.dailyRateCents, amountCents: remaining * rates.dailyRateCents });
  }
  const tiered = lines.reduce((s, l) => s + l.amountCents, 0);
  const plain = days * rates.dailyRateCents;
  if (tiered > plain) {
    return [{ code: "DAILY", label: { fr: "Tarif journalier", en: "Daily rate" }, quantity: days, unitCents: rates.dailyRateCents, amountCents: plain }];
  }
  return lines;
}

export function calculatePricing(input: PricingInput): PricingBreakdown {
  const days = billableDays(input.pickupAt, input.returnAt, input.gracePeriodMinutes);
  const rLines = days > 0 ? rentalLines(days, input.rates) : [];
  const rentalSubtotal = sum(rLines);

  const sLines: PriceLine[] = (input.addOns ?? [])
    .filter(({ addOn }) => addOn.enabled)
    .map(({ addOn, quantity = 1 }) => {
      const qty = addOn.per === "day" ? days * quantity : quantity;
      return { code: addOn.code, label: addOn.label, quantity: qty, unitCents: addOn.priceCents, amountCents: qty * addOn.priceCents };
    });
  const servicesSubtotal = sum(sLines);

  const discount = Math.min(Math.max(input.discount?.amountCents ?? 0, 0), rentalSubtotal + servicesSubtotal);
  // Discount is applied to the rental first, then services, so "rental only" taxes stay correct.
  const rentalAfterDiscount = Math.max(0, rentalSubtotal - discount);
  const servicesAfterDiscount = servicesSubtotal - Math.max(0, discount - rentalSubtotal);
  const taxable = rentalAfterDiscount + servicesAfterDiscount;

  const taxes: TaxResult[] = input.taxes
    .filter((t) => t.enabled)
    .map((t) => {
      if (t.perDayCents != null) {
        return { code: t.code, label: t.label, perDayCents: t.perDayCents, baseCents: days, amountCents: days * t.perDayCents, confirmed: t.confirmed };
      }
      const base = t.appliesTo === "rental_only" ? rentalAfterDiscount : taxable;
      const rate = t.ratePercent ?? 0;
      return { code: t.code, label: t.label, ratePercent: rate, baseCents: base, amountCents: Math.round((base * rate) / 100), confirmed: t.confirmed };
    });
  const taxTotal = taxes.reduce((s, t) => s + t.amountCents, 0);
  const rentalTotal = taxable + taxTotal;

  return {
    billableDays: days,
    rentalLines: rLines,
    rentalSubtotalCents: rentalSubtotal,
    serviceLines: sLines,
    servicesSubtotalCents: servicesSubtotal,
    discountCents: discount,
    discountLabel: discount > 0 ? input.discount?.label ?? null : null,
    taxableSubtotalCents: taxable,
    taxes,
    taxTotalCents: taxTotal,
    rentalTotalCents: rentalTotal,
    depositCents: input.rates.depositCents,
    totalCardRequirementCents: rentalTotal + input.rates.depositCents,
    allTaxesConfirmed: taxes.every((t) => t.confirmed),
  };
}

export function pricingFromSettings(
  settings: Settings,
  rates: RateCard,
  pickupAt: Date,
  returnAt: Date,
  addOnCodes: string[] = [],
) {
  const addOns = settings.fees.addOns.filter((a) => addOnCodes.includes(a.code)).map((addOn) => ({ addOn }));
  return calculatePricing({
    pickupAt,
    returnAt,
    rates,
    gracePeriodMinutes: settings.booking.gracePeriodMinutes,
    addOns,
    taxes: settings.taxes.lines,
  });
}

function sum(lines: PriceLine[]) {
  return lines.reduce((s, l) => s + l.amountCents, 0);
}
