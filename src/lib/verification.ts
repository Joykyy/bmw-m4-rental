import type { Settings } from "./settings-schema";

export type DocType = "drivers_licence_front" | "drivers_licence_back" | "proof_of_insurance" | "faq27_endorsement" | "additional_driver_licence" | "other";

export function requiredDocTypes(s: Settings): DocType[] {
  const out: DocType[] = ["drivers_licence_front", "drivers_licence_back"];
  if (s.eligibility.requireProofOfInsurance) out.push("proof_of_insurance");
  if (s.eligibility.requireFaq27) out.push("faq27_endorsement");
  return out;
}

export interface DocLike { doc_type: string; status: string; expires_on: string | null }

/** For each required type, the best current status (approved > under_review > submitted > rejected/expired > not_submitted). */
export function docChecklist(required: DocType[], docs: DocLike[], onDate: Date = new Date()) {
  const rank: Record<string, number> = { approved: 5, under_review: 4, submitted: 3, rejected: 1, expired: 1, not_submitted: 0 };
  return required.map((type) => {
    let best = "not_submitted";
    for (const d of docs.filter((x) => x.doc_type === type)) {
      const status = d.status === "approved" && d.expires_on && new Date(`${d.expires_on}T23:59:59Z`) < onDate ? "expired" : d.status;
      if ((rank[status] ?? 0) > (rank[best] ?? 0)) best = status;
    }
    return { type, status: best };
  });
}

export const allApproved = (list: { status: string }[]) => list.every((d) => d.status === "approved");
export const allSubmitted = (list: { status: string }[]) => list.every((d) => ["submitted", "under_review", "approved"].includes(d.status));

/** Whole years between two dates (birthdays, licence seniority). */
export function yearsBetween(from: Date, to: Date): number {
  let y = to.getUTCFullYear() - from.getUTCFullYear();
  const m = to.getUTCMonth() - from.getUTCMonth();
  if (m < 0 || (m === 0 && to.getUTCDate() < from.getUTCDate())) y--;
  return y;
}

export type EligibilityIssue = "under_min_age" | "licence_too_recent" | "licence_expires_before_return" | "licence_country_not_accepted";

export function checkEligibility(
  s: Settings,
  input: { dateOfBirth?: string | null; licenceIssuedOn?: string | null; licenceExpiresOn?: string | null; licenceCountry?: string | null },
  pickupAt: Date,
  returnAt: Date,
): EligibilityIssue[] {
  const issues: EligibilityIssue[] = [];
  const e = s.eligibility;
  if (input.dateOfBirth && yearsBetween(new Date(input.dateOfBirth), pickupAt) < e.minAge) issues.push("under_min_age");
  if (input.licenceIssuedOn && yearsBetween(new Date(input.licenceIssuedOn), pickupAt) < e.minLicenceYears) issues.push("licence_too_recent");
  if (input.licenceExpiresOn && new Date(`${input.licenceExpiresOn}T23:59:59Z`) < returnAt) issues.push("licence_expires_before_return");
  if (input.licenceCountry && e.acceptedLicenceCountries.length > 0 && !e.acceptedLicenceCountries.includes(input.licenceCountry)) issues.push("licence_country_not_accepted");
  return issues;
}
