// Folio ledger classification, per-category tax profiles, cash shifts with paid-outs and card scrubbing
// (Revision V: IMP-5.1, IMP-5.2, IMP-5.7, IMP-5.11).
import type { BookingStatus } from './booking.ts';
import { type TaxRules, type Total, withTax } from './tax.ts';

export const TAX_PROFILES = ['pbjt_service', 'ppn_vat', 'exempt'] as const;
export type TaxProfile = (typeof TAX_PROFILES)[number];

export const LEDGER_TYPES = ['deposit', 'guest', 'ar'] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export const BILL_PARTS = ['A', 'B', 'C'] as const;
export type BillPart = (typeof BILL_PARTS)[number];

export const BILL_CHARGE_CATEGORIES = [
  'food',
  'drink',
  'spa',
  'laundry',
  'transport',
  'damage',
  'late_departure',
  'other',
] as const;
export type BillChargeCategory = (typeof BILL_CHARGE_CATEGORIES)[number];

export const MAX_CHARGE_QUANTITY = 999;

export interface BillLineLike {
  folioWindow: BillPart;
  lineType: 'charge' | 'service_charge' | 'tax' | 'discount' | 'payment' | 'refund' | 'adjustment' | 'paid_out';
  amountIdr: number;
}

export interface BillPartTotals {
  chargesIdr: number;
  paymentsIdr: number;
  balanceIdr: number;
}

export interface BillTotals {
  all: BillPartTotals;
  A: BillPartTotals;
  B: BillPartTotals;
  C: BillPartTotals;
}

/**
 * Computes charges, net payments and balance for parts A, B, C and the whole bill (11.1.7, 11.1.8, T-229).
 * Balance always equals charges minus net payments, and part totals sum identically to the whole bill.
 */
export function computeBillTotals(lines: readonly BillLineLike[]): BillTotals {
  const empty = (): BillPartTotals => ({ chargesIdr: 0, paymentsIdr: 0, balanceIdr: 0 });
  const totals: BillTotals = { all: empty(), A: empty(), B: empty(), C: empty() };

  for (const line of lines) {
    const bucket = totals[line.folioWindow];
    if (line.lineType === 'payment' || line.lineType === 'refund') {
      // Payments are stored negative (-amount), refunds positive (+amount); net payments = -sum(amountIdr).
      const netDelta = -line.amountIdr;
      bucket.paymentsIdr += netDelta;
      totals.all.paymentsIdr += netDelta;
    } else {
      bucket.chargesIdr += line.amountIdr;
      totals.all.chargesIdr += line.amountIdr;
    }
  }

  for (const key of ['all', 'A', 'B', 'C'] as const) {
    totals[key].balanceIdr = totals[key].chargesIdr - totals[key].paymentsIdr;
  }
  return totals;
}

/** Validates and previews an extra charge with quantity 1..999 and hotel tax rules (11.3, C13, T-238). */
export function previewExtraCharge(input: {
  amountIdr: number;
  quantity: number;
  hotelTax: TaxRules;
  noTax?: boolean;
}): Total & { subtotalIdr: number } {
  if (!Number.isSafeInteger(input.amountIdr) || input.amountIdr <= 0) {
    throw new Error('Charge amount must be a positive whole number of rupiah.');
  }
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_CHARGE_QUANTITY) {
    throw new Error(`Quantity must be between 1 and ${MAX_CHARGE_QUANTITY}.`);
  }
  const subtotalIdr = input.amountIdr * input.quantity;
  if (!Number.isSafeInteger(subtotalIdr)) {
    throw new Error('Charge total is out of range.');
  }
  if (input.noTax) {
    return { subtotalIdr, price: subtotalIdr, serviceCharge: 0, tax: 0, total: subtotalIdr };
  }
  const calc = withTax(subtotalIdr, input.hotelTax);
  return { subtotalIdr, ...calc };
}

/** Default Indonesian VAT (PPN) in hundredths of 1 percent (11.00% = 1100). */
export const DEFAULT_PPN_VAT_HUNDREDTHS = 1100;

/**
 * Resolves effective tax rules for a charge category profile (IMP-5.2).
 * - `pbjt_service`: uses the hotel's PBJT + service charge settings.
 * - `ppn_vat`: applies VAT only (no hotel service charge, no tax-on-service compounding).
 * - `exempt`: 0% service charge and 0% tax (transfers, damage deposits, tips, pass-throughs).
 */
export function taxRulesForProfile(
  hotelTax: TaxRules,
  profile: TaxProfile,
  vatHundredths = DEFAULT_PPN_VAT_HUNDREDTHS,
): TaxRules {
  if (profile === 'pbjt_service') return hotelTax;
  if (profile === 'exempt') return { serviceCharge: 0, tax: 0, mode: 'added', taxOnService: false };
  if (!Number.isSafeInteger(vatHundredths) || vatHundredths < 0 || vatHundredths > 3000) {
    throw new Error('VAT percent must be between 0 and 30 percent.');
  }
  return { serviceCharge: 0, tax: vatHundredths, mode: hotelTax.mode, taxOnService: false };
}

/** Computes whole-rupiah charge breakdown under a category tax profile (IMP-5.2). */
export function chargeTotalWithProfile(
  amountIdr: number,
  hotelTax: TaxRules,
  profile: TaxProfile,
  vatHundredths = DEFAULT_PPN_VAT_HUNDREDTHS,
): Total {
  return withTax(amountIdr, taxRulesForProfile(hotelTax, profile, vatHundredths));
}

/**
 * Maps a booking status at payment time to the accounting ledger (IMP-5.1).
 * Pre-stay payments sit in the deposit ledger (unearned liability) until check-in.
 */
export function defaultLedgerForPayment(status: BookingStatus): LedgerType {
  if (
    status === 'quote' ||
    status === 'hold' ||
    status === 'confirmed' ||
    status === 'expired' ||
    status === 'paid_needs_rebooking'
  ) {
    return 'deposit';
  }
  return 'guest';
}

export interface CashShiftTotalsInput {
  openingFloatIdr: number;
  cashPaymentsIdr: number;
  cashRefundsIdr: number;
  /** Cash paid out by front desk on a guest's behalf (taxi, delivery, laundry, IMP-5.7). */
  cashPaidOutsIdr?: number;
}

/** Computes expected drawer cash at shift close in whole rupiah (11.7.4, IMP-5.7). */
export function expectedCashShiftIdr(input: CashShiftTotalsInput): number {
  const paidOuts = input.cashPaidOutsIdr ?? 0;
  for (const value of [input.openingFloatIdr, input.cashPaymentsIdr, input.cashRefundsIdr, paidOuts]) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('Cash shift amounts must be non-negative whole rupiah.');
    }
  }
  return input.openingFloatIdr + input.cashPaymentsIdr - input.cashRefundsIdr - paidOuts;
}

/** True when a digit string passes the Luhn payment-card checksum. */
function passesLuhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

// Matches 13-to-19-digit payment card numbers (plain, spaced or hyphenated) not prefixed by '+' or '0'.
const CARD_CANDIDATE = /(?<![+\d])([1-9](?:[ -]?\d){12,18})(?!\d)/g;

/**
 * Redacts Luhn-valid payment card numbers from free-text notes, remarks and references (IMP-5.11).
 * Leaves phone numbers, booking references and rupiah amounts intact.
 */
export function scrubCardNumbers(text: string): string {
  return text.replace(CARD_CANDIDATE, (match) => {
    const digits = match.replace(/[ -]/g, '');
    if (digits.length < 13 || digits.length > 19) return match;
    return passesLuhn(digits) ? '[CARD REDACTED]' : match;
  });
}
