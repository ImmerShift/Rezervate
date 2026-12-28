// Service charge and tax on a price (3.8.19, 7.3). Money is a whole number of rupiah (3.8.1).

export interface TaxRules {
  /** Hundredths of 1 percent, so 10 percent is 1000. */
  serviceCharge: number;
  tax: number;
  mode: 'added' | 'included';
  /** True when the tax also applies to the service charge. */
  taxOnService: boolean;
}

export interface Total {
  price: number;
  serviceCharge: number;
  tax: number;
  total: number;
}

const WHOLE = 10_000n;

/** A half rounds up (3.8.2). Both numbers are not negative. */
const divide = (amount: bigint, by: bigint) => (amount + by / 2n) / by;

/** `amount` is the price of the hotel. With "included", that price already holds the charge and the tax. */
export function withTax(amount: number, rules: TaxRules): Total {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('A price is a whole number of rupiah.');
  const value = BigInt(amount);
  const service = BigInt(rules.serviceCharge);
  const tax = BigInt(rules.tax);
  const result = (price: bigint, charge: bigint, taxed: bigint) => ({
    price: Number(price),
    serviceCharge: Number(charge),
    tax: Number(taxed),
    total: Number(price + charge + taxed),
  });

  if (rules.mode === 'added') {
    const charge = divide(value * service, WHOLE);
    const base = rules.taxOnService ? value + charge : value;
    return result(value, charge, divide(base * tax, WHOLE));
  }
  // Takes the parts out of the price. With tax > 0, tax takes the 1-rupiah rounding remainder.
  if (tax === 0n && service === 0n) return result(value, 0n, 0n);
  const price = rules.taxOnService
    ? divide(value * WHOLE * WHOLE, (WHOLE + service) * (WHOLE + tax))
    : divide(value * WHOLE, WHOLE + service + tax);
  if (tax === 0n) return result(price, value - price, 0n);
  const charge = divide(price * service, WHOLE);
  return result(price, charge, value - price - charge);
}

/** "10.00" or "7.5" from a form or the database, as hundredths of 1 percent. Null when it is not 0 to 30. */
export function percentValue(text: string): number | null {
  const match = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return value <= 3000 ? value : null;
}
