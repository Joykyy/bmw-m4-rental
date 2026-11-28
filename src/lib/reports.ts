/** Pure helpers for admin reports (unit-tested). Money in cents, times as ISO strings. */

export interface PaymentLike { amount_cents: number; amount_refunded_cents: number; paid_at: string | null; kind: string }
export interface ReservationLike { pickup_at: string; return_at: string; status: string }

/** Hours of [pickup, return) that fall inside [from, to). */
export function overlapHours(r: { pickup_at: string; return_at: string }, from: Date, to: Date) {
  const s = Math.max(new Date(r.pickup_at).getTime(), from.getTime());
  const e = Math.min(new Date(r.return_at).getTime(), to.getTime());
  return Math.max(0, (e - s) / 3600_000);
}

export function monthSummary(payments: PaymentLike[], reservations: ReservationLike[], from: Date, to: Date, vehicles = 1) {
  const inMonth = payments.filter((p) => p.paid_at && new Date(p.paid_at) >= from && new Date(p.paid_at) < to);
  const gross = inMonth.reduce((s, p) => s + p.amount_cents, 0);
  const refunded = inMonth.reduce((s, p) => s + p.amount_refunded_cents, 0);
  const rental = inMonth.filter((p) => p.kind === "rental").reduce((s, p) => s + p.amount_cents - p.amount_refunded_cents, 0);
  const counted = reservations.filter((r) => ["confirmed", "active", "completed", "disputed"].includes(r.status));
  const bookedHours = counted.reduce((s, r) => s + overlapHours(r, from, to), 0);
  const totalHours = ((to.getTime() - from.getTime()) / 3600_000) * vehicles;
  return {
    grossCents: gross,
    refundedCents: refunded,
    netCents: gross - refunded,
    rentalNetCents: rental,
    otherNetCents: gross - refunded - rental,
    bookedDays: Math.round((bookedHours / 24) * 10) / 10,
    utilization: totalHours > 0 ? bookedHours / totalHours : 0,
    cancelled: reservations.filter((r) => r.status === "cancelled" && overlapHours(r, from, to) > 0).length,
  };
}

/** RFC 4180 CSV with formula-injection protection for spreadsheet apps. */
export function toCsv(rows: Record<string, unknown>[], columns: string[]) {
  const esc = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => esc(r[c])).join(","))].join("\r\n");
}
