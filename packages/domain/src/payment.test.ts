// Unit tests for pure payment rules (3.5.3, 3.5.4, 3.5.22, 3.5.23, 3.5.25, 4.3, 7.4.2).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  balanceReminderMilestone,
  canReuseOpenPaymentLink,
  formatInvoiceNumber,
  formatReceiptNumber,
  hotelLocalClock,
  isOverdueBalanceAlertDue,
  maskEmail,
  maskSecretHint,
  nextStatusCheckDueAt,
  paymentLinkExpiry,
  resultPollIntervalMs,
} from './payment.ts';

describe('payment domain rules', () => {
  test('T-36 caps hold payment links at 30 minutes or hold end, and T-74 sets balance links to 24 hours', () => {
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

    // Default hold kind with no hold end -> 30-minute link.
    assert.equal(paymentLinkExpiry(null, start)?.toISOString(), '2027-03-01T10:30:00.000Z');

    // T-74 (4.3.3): Balance payment link works for 24 hours.
    assert.equal(paymentLinkExpiry(null, start, 'balance')?.toISOString(), '2027-03-02T10:00:00.000Z');
  });

  test('T-95 reuses an open link only for the same parts, same amount and > 5 minutes left', () => {
    const now = new Date('2027-02-20T10:00:00Z');
    const open = {
      status: 'pending',
      checkoutUrl: 'https://pay.example/bal-1',
      amountIdr: 2_354_660,
      coveredScheduleIds: [2],
      expiresAt: new Date('2027-02-21T09:00:00Z'),
    };
    assert.equal(canReuseOpenPaymentLink(open, [2], 2_354_660, now), true);
    // Amount changed -> cannot reuse.
    assert.equal(canReuseOpenPaymentLink(open, [2], 2_454_660, now), false);
    // Different parts -> cannot reuse.
    assert.equal(canReuseOpenPaymentLink(open, [2, 3], 2_354_660, now), false);
    // Exactly 5 minutes left -> cannot reuse (> 5 minutes required by 4.3.10).
    assert.equal(
      canReuseOpenPaymentLink({ ...open, expiresAt: new Date('2027-02-20T10:05:00Z') }, [2], 2_354_660, now),
      false,
    );
    // 5 minutes + 1 second left -> reusable.
    assert.equal(
      canReuseOpenPaymentLink({ ...open, expiresAt: new Date('2027-02-20T10:05:01Z') }, [2], 2_354_660, now),
      true,
    );
  });

  test('T-77 schedules M15 at 09:00 hotel time 3 days before and on due date, and overdue alert at 10:00 next day', () => {
    // 2027-02-23 09:00 Asia/Makassar (UTC+8) = 2027-02-23T01:00:00Z
    const feb23Morning = hotelLocalClock('Asia/Makassar', new Date('2027-02-23T01:00:00Z'));
    assert.deepEqual(feb23Morning, { date: '2027-02-23', hour: 9 });
    assert.equal(
      balanceReminderMilestone({
        dueDate: '2027-02-26',
        hotelDate: feb23Morning.date,
        hotelHour: feb23Morning.hour,
        reminder3dSentAt: null,
        reminderDueSentAt: null,
      }),
      '3d',
    );
    // Already sent -> null.
    assert.equal(
      balanceReminderMilestone({
        dueDate: '2027-02-26',
        hotelDate: '2027-02-23',
        hotelHour: 9,
        reminder3dSentAt: new Date('2027-02-23T01:00:00Z'),
        reminderDueSentAt: null,
      }),
      null,
    );
    // Due date at 09:00 -> 'due'.
    assert.equal(
      balanceReminderMilestone({
        dueDate: '2027-02-26',
        hotelDate: '2027-02-26',
        hotelHour: 9,
        reminder3dSentAt: new Date('2027-02-23T01:00:00Z'),
        reminderDueSentAt: null,
      }),
      'due',
    );
    // Not overdue on due date or before 10:00 next day.
    assert.equal(
      isOverdueBalanceAlertDue({
        dueDate: '2027-02-26',
        hotelDate: '2027-02-26',
        hotelHour: 10,
        overdueAlertSentAt: null,
      }),
      false,
    );
    assert.equal(
      isOverdueBalanceAlertDue({
        dueDate: '2027-02-26',
        hotelDate: '2027-02-27',
        hotelHour: 9,
        overdueAlertSentAt: null,
      }),
      false,
    );
    // Overdue at 10:00 on 27 Feb.
    assert.equal(
      isOverdueBalanceAlertDue({
        dueDate: '2027-02-26',
        hotelDate: '2027-02-27',
        hotelHour: 10,
        overdueAlertSentAt: null,
      }),
      true,
    );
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
