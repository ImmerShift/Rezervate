import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  chargeTotalWithProfile,
  defaultLedgerForPayment,
  expectedCashShiftIdr,
  scrubCardNumbers,
  taxRulesForProfile,
} from './folio.ts';
import type { TaxRules } from './tax.ts';

const HOTEL_TAX: TaxRules = { serviceCharge: 1000, tax: 1000, mode: 'added', taxOnService: true };

describe('folio, tax profile, paid-out and PCI scrubbing rules (Revision V)', () => {
  test('IMP-5.2 computes exact rupiah totals for pbjt_service, ppn_vat and exempt charge profiles', () => {
    assert.deepEqual(chargeTotalWithProfile(1_000_000, HOTEL_TAX, 'pbjt_service'), {
      price: 1_000_000,
      serviceCharge: 100_000,
      tax: 110_000,
      total: 1_210_000,
    });
    assert.deepEqual(chargeTotalWithProfile(1_000_000, HOTEL_TAX, 'ppn_vat'), {
      price: 1_000_000,
      serviceCharge: 0,
      tax: 110_000,
      total: 1_110_000,
    });
    assert.deepEqual(chargeTotalWithProfile(500_000, HOTEL_TAX, 'exempt'), {
      price: 500_000,
      serviceCharge: 0,
      tax: 0,
      total: 500_000,
    });
    assert.throws(() => taxRulesForProfile(HOTEL_TAX, 'ppn_vat', 3500));
  });

  test('IMP-5.1 routes pre-stay payments to deposit ledger and in-house payments to guest ledger', () => {
    assert.equal(defaultLedgerForPayment('hold'), 'deposit');
    assert.equal(defaultLedgerForPayment('confirmed'), 'deposit');
    assert.equal(defaultLedgerForPayment('expired'), 'deposit');
    assert.equal(defaultLedgerForPayment('paid_needs_rebooking'), 'deposit');
    assert.equal(defaultLedgerForPayment('checked_in'), 'guest');
    assert.equal(defaultLedgerForPayment('checked_out'), 'guest');
  });

  test('IMP-5.7 deducts cash paid-outs and refunds from expected drawer cash in whole rupiah', () => {
    assert.equal(
      expectedCashShiftIdr({
        openingFloatIdr: 1_000_000,
        cashPaymentsIdr: 2_500_000,
        cashRefundsIdr: 300_000,
        cashPaidOutsIdr: 350_000,
      }),
      2_850_000,
    );
    assert.equal(expectedCashShiftIdr({ openingFloatIdr: 500_000, cashPaymentsIdr: 0, cashRefundsIdr: 0 }), 500_000);
    assert.throws(() =>
      expectedCashShiftIdr({
        openingFloatIdr: 500_000,
        cashPaymentsIdr: 100.5,
        cashRefundsIdr: 0,
      }),
    );
  });

  test('IMP-5.11 redacts Luhn-valid card numbers while preserving phone numbers, refs and amounts', () => {
    assert.equal(scrubCardNumbers('Card 4532 0151 1283 0366 auth 123456'), 'Card [CARD REDACTED] auth 123456');
    assert.equal(scrubCardNumbers('Visa 4532-0151-1283-0366 paid'), 'Visa [CARD REDACTED] paid');
    assert.equal(scrubCardNumbers('Amex 378282246310005'), 'Amex [CARD REDACTED]');
    // Non-Luhn 16-digit string stays untouched, as do E.164 phones, refs and prices.
    assert.equal(
      scrubCardNumbers('Call +62 812 3456 7890 for EXV-2027-00001 Rp 2,662,000'),
      'Call +62 812 3456 7890 for EXV-2027-00001 Rp 2,662,000',
    );
    assert.equal(scrubCardNumbers('Ref 4532015112830367'), 'Ref 4532015112830367');
  });
});
