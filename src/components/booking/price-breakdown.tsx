import type { PricingBreakdown } from "@/lib/pricing";
import type { Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface BreakdownLabels {
  summary: string;
  rental: string;
  services: string;
  discount: string;
  taxes: string;
  rentalTotal: string;
  deposit: string;
  cardRequirement: string;
  taxNote: string;
  billableDays: string;
}

export function PriceBreakdown({ pricing, locale, labels, className }: { pricing: PricingBreakdown; locale: Locale; labels: BreakdownLabels; className?: string }) {
  const m = (c: number) => formatMoney(c, locale, { decimals: true });
  const row = "flex items-baseline justify-between gap-4 py-2 text-sm";
  return (
    <div className={cn("text-silver", className)}>
      <p className="eyebrow mb-3">{labels.summary}</p>
      <p className="mb-2 text-xs text-silver-2">{labels.billableDays.replace("{n}", String(pricing.billableDays))}</p>
      <div className="divide-y divide-line border-y border-line">
        {pricing.rentalLines.map((l) => (
          <div key={l.code} className={row}>
            <span>{l.label[locale]} · {l.quantity} × {m(l.unitCents)}</span>
            <span className="tabular-nums text-paper">{m(l.amountCents)}</span>
          </div>
        ))}
        {pricing.serviceLines.map((l) => (
          <div key={l.code} className={row}>
            <span>{l.label[locale]}{l.quantity > 1 ? ` · ${l.quantity} × ${m(l.unitCents)}` : ""}</span>
            <span className="tabular-nums text-paper">{m(l.amountCents)}</span>
          </div>
        ))}
        {pricing.discountCents > 0 && (
          <div className={row}>
            <span>{labels.discount}{pricing.discountLabel ? ` · ${pricing.discountLabel}` : ""}</span>
            <span className="tabular-nums text-ok">−{m(pricing.discountCents)}</span>
          </div>
        )}
        {pricing.taxes.map((tx) => (
          <div key={tx.code} className={row}>
            <span>
              {tx.label[locale]}
              {tx.ratePercent != null ? ` (${tx.ratePercent.toLocaleString(locale === "fr" ? "fr-CA" : "en-CA")} %)` : tx.perDayCents != null ? ` (${m(tx.perDayCents)} × ${tx.baseCents})` : ""}
            </span>
            <span className="tabular-nums text-paper">{m(tx.amountCents)}</span>
          </div>
        ))}
        <div className={cn(row, "py-3")}>
          <span className="font-medium text-paper">{labels.rentalTotal}</span>
          <span className="font-display text-lg tabular-nums text-paper">{m(pricing.rentalTotalCents)}</span>
        </div>
      </div>
      <div className="mt-4 rounded-sm border border-gold/30 bg-gold/[0.04] px-4 py-3">
        <div className="flex items-baseline justify-between gap-4 text-sm">
          <span className="text-paper">{labels.deposit}</span>
          <span className="tabular-nums text-gold">{m(pricing.depositCents)}</span>
        </div>
      </div>
      <p className="mt-3 flex justify-between text-xs text-silver-2">
        <span>{labels.cardRequirement}</span>
        <span className="tabular-nums">{m(pricing.totalCardRequirementCents)}</span>
      </p>
      {!pricing.allTaxesConfirmed && <p className="mt-3 text-xs text-warn/90">{labels.taxNote}</p>}
    </div>
  );
}
