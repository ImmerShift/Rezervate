// Money is a whole number of Rupiah. A screen never rounds or calculates it.

const thousands = (value: number) => String(Math.abs(value)).replace(/\B(?=(\d{3})+$)/g, ',');

export function formatRupiah(amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Money must be a whole number of Rupiah.');
  return `${amount < 0 ? '-' : ''}Rp ${thousands(amount)}`;
}

/** Display-only currency estimate for guest screens (3.1.11). Payment is always in Rupiah. */
export function formatEstimate(amountIdr: number, currency: string, idrPerUnit: number): string {
  if (!Number.isSafeInteger(amountIdr)) throw new RangeError('Money must be a whole number of Rupiah.');
  if (!(idrPerUnit > 0) || !Number.isFinite(idrPerUnit)) throw new RangeError('Exchange rate must be positive.');
  const units = Math.round(Math.abs(amountIdr) / idrPerUnit);
  return `~${amountIdr < 0 ? '-' : ''}${currency} ${thousands(units)}`;
}

/** Compact nightly price shown under each date cell in the date selector (3.1.13). */
export function formatNightCell(amountIdr: number, rate?: { code: string; idr_per_unit: number } | null): string {
  if (!Number.isSafeInteger(amountIdr)) throw new RangeError('Money must be a whole number of Rupiah.');
  if (rate) return `~${thousands(Math.round(amountIdr / rate.idr_per_unit))}`;
  if (amountIdr >= 1000 && amountIdr % 1000 === 0) return `${thousands(amountIdr / 1000)}k`;
  return thousands(amountIdr);
}
