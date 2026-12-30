// Counts use Western digits even in Arabic browsers. Preserve the previous
// precision of locale-formatted fractions and leave missing values absent.
const decimal = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 3 });

export function displayNumber(value: number | bigint): string;
export function displayNumber(value: number | bigint | null | undefined): string | undefined;
export function displayNumber(value: number | bigint | null | undefined): string | undefined {
  if (value == null) return undefined;
  return Number.isInteger(value) || typeof value === 'bigint' ? String(value) : decimal.format(value);
}
