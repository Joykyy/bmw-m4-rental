import { describe, expect, it } from "vitest";
import { compareInspections, INSPECTION_AREAS, type InspectionSnapshot } from "@/lib/inspection";

const base = (over: Partial<InspectionSnapshot> = {}): InspectionSnapshot => ({
  odometer_km: 10_000,
  fuel_eighths: 8,
  items: INSPECTION_AREAS.map((a) => ({ area: a.key, condition: "ok" as const, notes: null })),
  ...over,
});

describe("compareInspections", () => {
  it("reports only areas that got worse", () => {
    const pickup = base({ items: base().items.map((i) => (i.area === "wheel_fl" ? { ...i, condition: "minor_wear" } : i)) });
    const ret = base({ items: base().items.map((i) => (i.area === "front_bumper" ? { ...i, condition: "damage", notes: "scuff" } : i.area === "wheel_fl" ? { ...i, condition: "minor_wear" } : i)) });
    const c = compareInspections(pickup, ret, { kmPerDay: null, billableDays: 2 });
    expect(c.changedAreas).toEqual([{ area: "front_bumper", from: "ok", to: "damage", notes: "scuff" }]);
  });

  it("ignores areas not checked on either side", () => {
    const pickup = base({ items: base().items.map((i) => (i.area === "roof" ? { ...i, condition: "not_checked" } : i)) });
    const ret = base({ items: base().items.map((i) => (i.area === "roof" ? { ...i, condition: "damage" } : i)) });
    expect(compareInspections(pickup, ret, { kmPerDay: 200, billableDays: 1 }).changedAreas).toHaveLength(0);
  });

  it("computes distance, allowance, excess and fuel", () => {
    const c = compareInspections(base(), base({ odometer_km: 10_650, fuel_eighths: 5 }), { kmPerDay: 250, billableDays: 2 });
    expect(c).toMatchObject({ distanceKm: 650, allowanceKm: 500, excessKm: 150, fuelDeltaEighths: -3 });
  });

  it("leaves excess unknown when no mileage allowance is set", () => {
    expect(compareInspections(base(), base({ odometer_km: 11_000 }), { kmPerDay: null, billableDays: 3 }).excessKm).toBeNull();
  });
});
