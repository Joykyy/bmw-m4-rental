import { describe, expect, it } from "vitest";
import { checkEligibility, docChecklist, requiredDocTypes, yearsBetween } from "@/lib/verification";
import { defaultSettings } from "@/lib/settings-schema";

const pickup = new Date("2026-12-10T15:00:00Z");
const ret = new Date("2026-12-12T15:00:00Z");

describe("eligibility", () => {
  it("computes whole years", () => {
    expect(yearsBetween(new Date("2000-12-11"), pickup)).toBe(25);
    expect(yearsBetween(new Date("2001-12-11"), pickup)).toBe(24);
  });
  it("flags age, licence seniority, expiry and country", () => {
    const issues = checkEligibility(defaultSettings, { dateOfBirth: "2005-01-01", licenceIssuedOn: "2025-01-01", licenceExpiresOn: "2026-12-11", licenceCountry: "FR" }, pickup, ret);
    expect(issues.sort()).toEqual(["licence_country_not_accepted", "licence_expires_before_return", "licence_too_recent", "under_min_age"]);
  });
  it("passes an eligible renter", () => {
    expect(checkEligibility(defaultSettings, { dateOfBirth: "1990-01-01", licenceIssuedOn: "2010-01-01", licenceExpiresOn: "2030-01-01", licenceCountry: "CA" }, pickup, ret)).toEqual([]);
  });
});

describe("documents", () => {
  it("requires FAQ 27 only when configured", () => {
    expect(requiredDocTypes(defaultSettings)).not.toContain("faq27_endorsement");
    const s = { ...defaultSettings, eligibility: { ...defaultSettings.eligibility, requireFaq27: true } };
    expect(requiredDocTypes(s)).toContain("faq27_endorsement");
  });
  it("never treats an expired approved document as approved", () => {
    const list = docChecklist(["proof_of_insurance"], [{ doc_type: "proof_of_insurance", status: "approved", expires_on: "2026-01-01" }], pickup);
    expect(list[0].status).toBe("expired");
  });
  it("picks the best status among uploads", () => {
    const list = docChecklist(["drivers_licence_front"], [
      { doc_type: "drivers_licence_front", status: "rejected", expires_on: null },
      { doc_type: "drivers_licence_front", status: "submitted", expires_on: null },
    ]);
    expect(list[0].status).toBe("submitted");
  });
});
