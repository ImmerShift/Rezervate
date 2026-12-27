// Daily market rates from fawazahmed0/exchange-api, a free service with no key.
// https://github.com/fawazahmed0/exchange-api

const ADDRESSES = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.json',
  'https://latest.currency-api.pages.dev/v1/currencies/idr.json',
];

/** Rupiah for 1 unit of each asked currency. It throws when neither address gives each currency. */
export async function fetchIdrRates(
  currencies: readonly string[],
  get: typeof fetch = fetch,
): Promise<{ currency: string; idrPerUnit: number }[]> {
  let fault: unknown;
  for (const address of ADDRESSES) {
    try {
      const answer = await get(address, { signal: AbortSignal.timeout(10_000) });
      if (!answer.ok) throw new Error(`The rate service answered ${answer.status}.`);
      const { idr } = (await answer.json()) as { idr?: Record<string, unknown> };
      return currencies.map((currency) => {
        // The service gives units of the currency for 1 rupiah.
        const units = idr?.[currency.toLowerCase()];
        if (typeof units !== 'number' || !Number.isFinite(units) || units <= 0) {
          throw new Error(`The rate service gave no rate for ${currency}.`);
        }
        return { currency, idrPerUnit: Number((1 / units).toFixed(8)) };
      });
    } catch (error) {
      fault = error;
    }
  }
  throw fault;
}
