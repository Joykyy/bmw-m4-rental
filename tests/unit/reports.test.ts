import { describe, expect, it } from "vitest";
import { monthSummary, overlapHours, toCsv } from "@/lib/reports";

const from = new Date("2027-06-01T04:00:00Z");
const to = new Date("2027-07-01T04:00:00Z");

describe("reports", () => {
  it("clips rental hours to the month", () => {
    expect(overlapHours({ pickup_at: "2027-05-31T04:00:00Z", return_at: "2027-06-02T04:00:00Z" }, from, to)).toBe(24);
  });
  it("summarises net revenue and utilization", () => {
    const s = monthSummary(
      [
        { amount_cents: 100_000, amount_refunded_cents: 20_000, paid_at: "2027-06-10T12:00:00Z", kind: "rental" },
        { amount_cents: 5_000, amount_refunded_cents: 0, paid_at: "2027-06-11T12:00:00Z", kind: "incident_charge" },
        { amount_cents: 9_999, amount_refunded_cents: 0, paid_at: "2027-07-02T12:00:00Z", kind: "rental" },
      ],
      [{ pickup_at: "2027-06-10T13:00:00Z", return_at: "2027-06-13T13:00:00Z", status: "completed" }, { pickup_at: "2027-06-20T13:00:00Z", return_at: "2027-06-21T13:00:00Z", status: "cancelled" }],
      from, to,
    );
    expect(s).toMatchObject({ grossCents: 105_000, refundedCents: 20_000, netCents: 85_000, rentalNetCents: 80_000, otherNetCents: 5_000, bookedDays: 3, cancelled: 1 });
    expect(s.utilization).toBeCloseTo(3 / 30);
  });
  it("escapes CSV and neutralises formulas", () => {
    expect(toCsv([{ a: '=HYPERLINK("x")', b: "x,y" }], ["a", "b"])).toBe('a,b\r\n"\'=HYPERLINK(""x"")","x,y"');
  });
});
