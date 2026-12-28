// Money is a whole number of Rupiah. A screen never rounds or calculates it.

const thousands = (value: number) => String(Math.abs(value)).replace(/\B(?=(\d{3})+$)/g, ',');

export function formatRupiah(amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Money must be a whole number of Rupiah.');
  return `${amount < 0 ? '-' : ''}Rp ${thousands(amount)}`;
}

const convertedUnits = (amountIdr: number, idrPerUnit: number) => {
  const abs = Math.abs(amountIdr);
  if (abs === 0) return 0;
  return Math.max(1, Math.round(abs / idrPerUnit));
};

/** Display-only currency estimate for guest screens (3.1.11). Payment is always in Rupiah. */
export function formatEstimate(amountIdr: number, currency: string, idrPerUnit: number): string {
  if (!Number.isSafeInteger(amountIdr)) throw new RangeError('Money must be a whole number of Rupiah.');
  if (!(idrPerUnit > 0) || !Number.isFinite(idrPerUnit)) throw new RangeError('Exchange rate must be positive.');
  const units = convertedUnits(amountIdr, idrPerUnit);
  return `~${amountIdr < 0 ? '-' : ''}${currency} ${thousands(units)}`;
}

/** Compact nightly price shown under each date cell in the date selector (3.1.13). */
export function formatNightCell(amountIdr: number, rate?: { code: string; idr_per_unit: number } | null): string {
  if (!Number.isSafeInteger(amountIdr)) throw new RangeError('Money must be a whole number of Rupiah.');
  if (rate) return `~${thousands(convertedUnits(amountIdr, rate.idr_per_unit))}`;
  // Integer half-up rounding to thousands keeps labels short on 320px phones (full amount stays in title/aria-label).
  if (amountIdr >= 10_000) return `${thousands(Math.trunc((amountIdr + 500) / 1000))}k`;
  return thousands(amountIdr);
}
