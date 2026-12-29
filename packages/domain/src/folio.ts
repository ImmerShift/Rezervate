// Folio ledger classification, per-category tax profiles, cash shifts with paid-outs and card scrubbing
// (Revision V: IMP-5.1, IMP-5.2, IMP-5.7, IMP-5.11).
import type { BookingStatus } from './booking.ts';
import { type TaxRules, type Total, withTax } from './tax.ts';

export const TAX_PROFILES = ['pbjt_service', 'ppn_vat', 'exempt'] as const;
export type TaxProfile = (typeof TAX_PROFILES)[number];

export const LEDGER_TYPES = ['deposit', 'guest', 'ar'] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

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
