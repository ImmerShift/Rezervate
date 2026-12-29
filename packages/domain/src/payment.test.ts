// Unit tests for pure payment rules (3.5.3, 3.5.4, 3.5.22, 3.5.23, 3.5.25, 7.4.2).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  formatInvoiceNumber,
  formatReceiptNumber,
  maskEmail,
  maskSecretHint,
  nextStatusCheckDueAt,
  paymentLinkExpiry,
  resultPollIntervalMs,
} from './payment.ts';

describe('payment domain rules', () => {
  test('T-36 caps payment link at 30 minutes or hold end, and refuses < 2 minutes left', () => {
    const start = new Date('2027-03-01T10:00:00Z');
    const holdEnd = new Date('2027-03-01T10:45:00Z');

    // Fresh hold -> 30-minute link (10:30).
    assert.equal(paymentLinkExpiry(holdEnd, start)?.toISOString(), '2027-03-01T10:30:00.000Z');

    // 10 minutes left on hold -> link ends at hold end (10:45).
    assert.equal(
      paymentLinkExpiry(holdEnd, new Date('2027-03-01T10:35:00Z'))?.toISOString(),
      '2027-03-01T10:45:00.000Z',
    );

    // 44 minutes elapsed (1 minute left) -> refused (null).
    assert.equal(paymentLinkExpiry(holdEnd, new Date('2027-03-01T10:44:00Z')), null);

    // Confirmed booking with no hold end -> 30-minute link.
    assert.equal(paymentLinkExpiry(null, start)?.toISOString(), '2027-03-01T10:30:00.000Z');
  });

  test('T-48 schedules status checks at +5m, +30m and +6h after link expiry (10:35, 11:00, 16:30)', () => {
    const linkEnd = new Date('2027-03-01T10:30:00Z');
    assert.equal(nextStatusCheckDueAt(linkEnd, 0)?.toISOString(), '2027-03-01T10:35:00.000Z');
    assert.equal(nextStatusCheckDueAt(linkEnd, 1)?.toISOString(), '2027-03-01T11:00:00.000Z');
    assert.equal(nextStatusCheckDueAt(linkEnd, 2)?.toISOString(), '2027-03-01T16:30:00.000Z');
    assert.equal(nextStatusCheckDueAt(linkEnd, 3), null);
  });

  test('formats invoice numbers, receipt numbers, masked emails, key hints and poll intervals', () => {
    assert.equal(formatInvoiceNumber('EXV-2027-00001', 1, 1), 'EXV-2027-00001-P1');
    assert.equal(formatInvoiceNumber('EXV-2027-00001', 1, 2), 'EXV-2027-00001-P1-R2');
    assert.equal(formatInvoiceNumber('EXV-2027-00001', 1, 5), 'EXV-2027-00001-P1-R5');
    assert.equal(formatReceiptNumber('EXV', 2027, 1), 'EXV-RCP-2027-00001');
    assert.equal(maskEmail('ana@example.com'), 'a***@example.com');
    assert.equal(maskEmail('  Budi.S@GMAIL.COM '), 'b***@gmail.com');
    assert.equal(maskEmail(''), '');
    assert.equal(maskSecretHint('xnd_development_abc1234'), '1234');
    assert.equal(resultPollIntervalMs(0), 3_000);
    assert.equal(resultPollIntervalMs(119_999), 3_000);
    assert.equal(resultPollIntervalMs(120_000), 15_000);
  });
});
