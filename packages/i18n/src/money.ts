// Money is a whole number of Rupiah. A screen never rounds or calculates it.

export function formatRupiah(amount: number): string {
  if (!Number.isSafeInteger(amount)) throw new RangeError('Money must be a whole number of Rupiah.');
  const digits = String(Math.abs(amount)).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${amount < 0 ? '-' : ''}Rp ${digits}`;
}
