import { describe, expect, it } from "vitest";
import { billableDays, calculatePricing, rentalLines } from "@/lib/pricing";
import { defaultSettings } from "@/lib/settings-schema";

const rates = { dailyRateCents: 45000, weeklyRateCents: null, monthlyRateCents: null, depositCents: 400000 };
const t = (s: string) => new Date(s);

describe("billableDays", () => {
  it("bills 24h periods", () => {
    expect(billableDays(t("2026-12-01T15:00:00Z"), t("2026-12-04T15:00:00Z"), 59)).toBe(3);
  });
  it("applies the grace period", () => {
    expect(billableDays(t("2026-12-01T15:00:00Z"), t("2026-12-04T15:59:00Z"), 59)).toBe(3);
    expect(billableDays(t("2026-12-01T15:00:00Z"), t("2026-12-04T16:00:00Z"), 59)).toBe(4);
  });
  it("bills at least one day", () => {
    expect(billableDays(t("2026-12-01T15:00:00Z"), t("2026-12-01T17:00:00Z"), 59)).toBe(1);
  });
  it("returns 0 for inverted ranges", () => {
    expect(billableDays(t("2026-12-02T15:00:00Z"), t("2026-12-01T15:00:00Z"), 59)).toBe(0);
  });
});

describe("calculatePricing", () => {
  it("matches the brief: 3 days x $450 = $1,350 before tax, deposit separate", () => {
    const p = calculatePricing({
      pickupAt: t("2026-12-01T15:00:00Z"),
      returnAt: t("2026-12-04T15:00:00Z"),
      rates,
      gracePeriodMinutes: 59,
      taxes: [],
    });
    expect(p.rentalSubtotalCents).toBe(135000);
    expect(p.rentalTotalCents).toBe(135000);
    expect(p.depositCents).toBe(400000);
    expect(p.totalCardRequirementCents).toBe(535000);
  });

  it("applies default Quebec taxes and per-day duty", () => {
    const p = calculatePricing({
      pickupAt: t("2026-12-01T15:00:00Z"),
      returnAt: t("2026-12-04T15:00:00Z"),
      rates,
      gracePeriodMinutes: 59,
      taxes: defaultSettings.taxes.lines,
    });
    const byCode = Object.fromEntries(p.taxes.map((x) => [x.code, x.amountCents]));
    expect(byCode.GST).toBe(6750); // 5% of 1350
    expect(byCode.QST).toBe(13466); // 9.975% of 1350 = 134.6625
    expect(byCode.QC_RENTAL_DUTY).toBe(900); // $3 x 3 days
    expect(p.rentalTotalCents).toBe(135000 + 6750 + 13466 + 900);
    expect(p.allTaxesConfirmed).toBe(false);
    // The deposit is never part of the rental total.
    expect(p.rentalTotalCents).toBeLessThan(p.totalCardRequirementCents);
  });

  it("applies add-ons and caps discounts", () => {
    const p = calculatePricing({
      pickupAt: t("2026-12-01T15:00:00Z"),
      returnAt: t("2026-12-03T15:00:00Z"),
      rates,
      gracePeriodMinutes: 59,
      addOns: [
        { addOn: { code: "KM", label: { fr: "Km", en: "Km" }, priceCents: 5000, per: "day", enabled: true } },
        { addOn: { code: "DEL", label: { fr: "Liv", en: "Del" }, priceCents: 10000, per: "rental", enabled: true } },
        { addOn: { code: "OFF", label: { fr: "x", en: "x" }, priceCents: 99999, per: "rental", enabled: false } },
      ],
      discount: { label: "Promo", amountCents: 1_000_000 },
      taxes: [],
    });
    expect(p.servicesSubtotalCents).toBe(20000);
    expect(p.discountCents).toBe(110000); // capped at rental + services
    expect(p.rentalTotalCents).toBe(0);
  });
});

describe("rentalLines", () => {
  it("uses weekly and monthly rates when cheaper", () => {
    const lines = rentalLines(38, { ...rates, weeklyRateCents: 270000, monthlyRateCents: 900000 });
    expect(lines.map((l) => [l.code, l.quantity])).toEqual([["MONTHLY", 1], ["WEEKLY", 1], ["DAILY", 1]]);
  });
  it("never costs more than plain daily pricing", () => {
    const lines = rentalLines(7, { ...rates, weeklyRateCents: 999999 });
    expect(lines).toHaveLength(1);
    expect(lines[0].amountCents).toBe(7 * 45000);
  });
});
