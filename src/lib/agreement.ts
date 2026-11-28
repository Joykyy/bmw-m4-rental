import { createHash } from "node:crypto";
import type { Locale } from "@/lib/i18n/config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Settings } from "@/lib/settings-schema";

/** Placeholders an agreement template may use: {{name}}. */
export const AGREEMENT_VARIABLES = [
  "business_name", "business_legal_name", "business_address", "business_phone", "business_email",
  "renter_name", "renter_email", "renter_phone", "renter_address", "licence_number", "licence_jurisdiction", "licence_expires_on",
  "reservation_reference", "vehicle", "vehicle_vin", "vehicle_plate",
  "pickup_at", "return_at", "billable_days", "rental_total", "deposit", "km_per_day", "excess_km_fee", "late_fee_per_hour",
  "cleaning_fee", "smoking_fee", "lost_key_fee", "geographic_restriction", "free_cancellation_hours", "min_age",
] as const;
export type AgreementVar = (typeof AGREEMENT_VARIABLES)[number];
export type AgreementVars = Partial<Record<AgreementVar, string>>;

/** Replaces {{var}}. Unknown or empty variables stay visible as [var] so staff notice them before sending. */
export function renderAgreement(body: string, vars: AgreementVars): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const text = body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, key: string) => {
    const v = vars[key as AgreementVar];
    if (v === undefined || v === "") {
      missing.add(key);
      return `[${key}]`;
    }
    // Values go into Markdown (no raw HTML is ever rendered): drop the characters that form bold or links.
    return v.replace(/[*[\]\n]/g, " ");
  });
  return { text, missing: [...missing] };
}

/** Hash of exactly what the renter sees in both languages. Stored with the agreement and each signature. */
export function agreementHash(renderedFr: string, renderedEn: string): string {
  return createHash("sha256").update(`fr\n${renderedFr}\n---\nen\n${renderedEn}`, "utf8").digest("hex");
}

export function consentText(locale: Locale, name: string, hash: string) {
  return locale === "fr"
    ? `Moi, ${name}, j'ai lu le contrat de location (empreinte ${hash.slice(0, 16)}) et j'accepte d'être lié par ses conditions. Je consens à le signer électroniquement en tapant mon nom.`
    : `I, ${name}, have read the rental agreement (fingerprint ${hash.slice(0, 16)}) and agree to be bound by its terms. I consent to sign it electronically by typing my name.`;
}

/** Loose name comparison for the typed signature: accents, case and extra spaces are ignored. */
export function sameName(a: string, b: string) {
  const n = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z' -]/g, "").replace(/\s+/g, " ").trim();
  return n(a).length >= 3 && n(a) === n(b);
}

export function buildAgreementVars(
  locale: Locale,
  s: Settings,
  data: {
    reference: string; pickupAt: string; returnAt: string; billableDays: number; rentalTotalCents: number; depositCents: number;
    vehicle: { make: string; model: string; trim: string | null; year: number | null; mileage_km_per_day: number | null };
    registration?: { vin: string | null; plate: string | null } | null;
    customer: { full_name: string | null; email: string; phone: string | null; address_line: string | null; city: string | null; province: string | null; postal_code: string | null; licence_number: string | null; licence_province: string | null; licence_country: string | null; licence_expires_on: string | null };
  },
): AgreementVars {
  const m = (c: number) => (c > 0 ? formatMoney(c, locale, { decimals: true }) : "");
  const b = s.business;
  const c = data.customer;
  return {
    business_name: b.name,
    business_legal_name: b.legalName,
    business_address: [b.addressLine, b.city, b.province, b.postalCode].filter(Boolean).join(", "),
    business_phone: b.phone,
    business_email: b.email,
    renter_name: c.full_name ?? "",
    renter_email: c.email,
    renter_phone: c.phone ?? "",
    renter_address: [c.address_line, c.city, c.province, c.postal_code].filter(Boolean).join(", "),
    licence_number: c.licence_number ?? "",
    licence_jurisdiction: [c.licence_province, c.licence_country].filter(Boolean).join(", "),
    licence_expires_on: c.licence_expires_on ?? "",
    reservation_reference: data.reference,
    vehicle: [data.vehicle.year, data.vehicle.make, data.vehicle.model, data.vehicle.trim].filter(Boolean).join(" "),
    vehicle_vin: data.registration?.vin ?? "",
    vehicle_plate: data.registration?.plate ?? "",
    pickup_at: formatDateTime(data.pickupAt, locale, "PPPP p"),
    return_at: formatDateTime(data.returnAt, locale, "PPPP p"),
    billable_days: String(data.billableDays),
    rental_total: m(data.rentalTotalCents),
    deposit: m(data.depositCents),
    km_per_day: data.vehicle.mileage_km_per_day != null ? String(data.vehicle.mileage_km_per_day) : "",
    excess_km_fee: m(s.fees.excessKmCents),
    late_fee_per_hour: m(s.fees.lateReturnPerHourCents),
    cleaning_fee: m(s.fees.cleaningFeeCents),
    smoking_fee: m(s.fees.smokingFeeCents),
    lost_key_fee: m(s.fees.lostKeyFeeCents),
    geographic_restriction: locale === "fr" ? s.eligibility.geographicRestriction.fr : s.eligibility.geographicRestriction.en,
    free_cancellation_hours: String(s.fees.freeCancellationHours),
    min_age: String(s.eligibility.minAge),
  };
}
