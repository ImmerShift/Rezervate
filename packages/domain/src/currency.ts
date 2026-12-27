// Currencies for price estimates. A guest always pays in rupiah (7.3.8 to 7.3.11).

export const CURRENCIES = ['AUD', 'USD', 'EUR', 'GBP', 'SGD', 'CNY', 'JPY'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const RATE_LIFE_MS = 72 * 60 * 60 * 1000;

/**
 * The rate that guests see, as rupiah for 1 unit. A fixed rate of the hotel wins. Null hides the currency:
 * no rate yet, or the newest one is older than 72 hours.
 */
export function shownRate(
  fixed: number | undefined,
  fetched: { idrPerUnit: number; fetchedAt: Date } | undefined,
  now: Date,
): number | null {
  if (fixed !== undefined) return fixed;
  if (!fetched || now.getTime() - fetched.fetchedAt.getTime() > RATE_LIFE_MS) return null;
  return fetched.idrPerUnit;
}
