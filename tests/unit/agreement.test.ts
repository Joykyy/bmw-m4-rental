import { describe, expect, it } from "vitest";
import { agreementHash, buildAgreementVars, renderAgreement, sameName } from "@/lib/agreement";
import { defaultSettings } from "@/lib/settings-schema";

describe("renderAgreement", () => {
  it("fills variables and reports missing ones visibly", () => {
    const r = renderAgreement("Hi {{renter_name}}, car {{vehicle}} VIN {{vehicle_vin}}", { renter_name: "Alex", vehicle: "BMW M4" });
    expect(r.text).toBe("Hi Alex, car BMW M4 VIN [vehicle_vin]");
    expect(r.missing).toEqual(["vehicle_vin"]);
  });
  it("neutralises markdown in values", () => {
    expect(renderAgreement("{{renter_name}}", { renter_name: "**[x](javascript:1)**" }).text).not.toContain("**");
  });
});

describe("agreementHash", () => {
  it("is stable and changes with either language", () => {
    const a = agreementHash("fr", "en");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(agreementHash("fr", "en")).toBe(a);
    expect(agreementHash("fr ", "en")).not.toBe(a);
    expect(agreementHash("fr", "en.")).not.toBe(a);
  });
});

describe("sameName", () => {
  it("ignores accents, case and spacing", () => {
    expect(sameName("  helene  TREMBLAY", "Hélène Tremblay")).toBe(true);
    expect(sameName("Jean", "Jeanne")).toBe(false);
    expect(sameName("ab", "ab")).toBe(false);
  });
});

describe("buildAgreementVars", () => {
  it("formats money and dates in the requested language", () => {
    const vars = buildAgreementVars("fr", defaultSettings, {
      reference: "M4-TEST", pickupAt: "2027-06-01T13:00:00Z", returnAt: "2027-06-03T13:00:00Z", billableDays: 2, rentalTotalCents: 103_478, depositCents: 400_000,
      vehicle: { make: "BMW", model: "M4", trim: "Competition", year: null, mileage_km_per_day: null },
      customer: { full_name: "Alex Roy", email: "a@example.com", phone: null, address_line: null, city: null, province: null, postal_code: null, licence_number: null, licence_province: null, licence_country: null, licence_expires_on: null },
    });
    expect(vars.vehicle).toBe("BMW M4 Competition");
    expect(vars.deposit).toContain("4");
    expect(vars.pickup_at).toMatch(/2027/);
    expect(vars.km_per_day).toBe("");
  });
});
