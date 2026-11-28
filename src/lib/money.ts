/** "1 234,50" / "1234.50" / "$450" → cents. Returns null for empty or invalid input. */
export function parseMoneyToCents(input: FormDataEntryValue | null | undefined): number | null {
  if (input == null) return null;
  const s = String(input).trim().replace(/[\s$]/g, "").replace(/ /g, "");
  if (!s) return null;
  const normalized = s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

export const centsToInput = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(c % 100 === 0 ? 0 : 2));
