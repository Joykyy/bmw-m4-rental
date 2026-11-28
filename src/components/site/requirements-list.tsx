import type { Locale } from "@/lib/i18n/config";
import { pick } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { t } from "@/lib/i18n/interpolate";
import type { Settings } from "@/lib/settings-schema";
import type { Vehicle } from "@/lib/types";
import { formatMoney } from "@/lib/format";
import { DefinitionList } from "@/components/ui/misc";

const countryNames: Record<string, { fr: string; en: string }> = {
  CA: { fr: "Canada", en: "Canada" },
  US: { fr: "États-Unis", en: "United States" },
};

export function RequirementsList({ locale, d, settings, vehicle }: { locale: Locale; d: Dictionary; settings: Settings; vehicle: Vehicle | null }) {
  const e = settings.eligibility;
  const r = d.requirements;
  const countries = e.acceptedLicenceCountries.map((c) => countryNames[c]?.[locale] ?? c).join(", ");
  const items = [
    { term: r.minAge, value: t(r.minAgeValue, { age: e.minAge }) },
    { term: r.experience, value: t(r.experienceValue, { years: e.minLicenceYears }) },
    { term: r.licence, value: t(r.licenceValue, { countries }) },
    { term: r.insurance, value: e.requireProofOfInsurance ? r.insuranceValue : r.insuranceNotRequired },
    ...(e.requireFaq27 ? [{ term: r.faq27, value: r.faq27Value }] : []),
    ...(vehicle ? [{ term: r.deposit, value: t(r.depositValue, { amount: formatMoney(vehicle.depositCents, locale) }) }] : []),
    ...(vehicle?.mileageAllowanceKmPerDay ? [{ term: r.mileage, value: t(r.mileageValue, { km: vehicle.mileageAllowanceKmPerDay }) }] : []),
    { term: r.geography, value: pick(locale, e.geographicRestriction.fr, e.geographicRestriction.en) },
    { term: r.restrictions, value: <>{r.restrictionsValue}{e.additionalDriversAllowed && <> {r.additionalDriversAllowed}</>}</> },
    { term: r.payment, value: r.paymentValue },
    { term: r.verification, value: r.verificationValue },
  ];
  const notes = pick(locale, e.notes.fr, e.notes.en);
  return (
    <>
      <DefinitionList items={items} />
      {notes && <p className="mt-4 text-sm text-silver">{notes}</p>}
    </>
  );
}
