// Tests for timed payment jobs: 45-min hold release (T-46), 3-min M02 reminder and +5m/+30m/+6h status checks (T-48).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createLinkSecret, createTestDatabase, readKeys, sealValue } from '@rezervate/db';
import type { Email, PaymentGatewayAdapter } from '@rezervate/integrations';
import {
  alertOverdueBalancesJob,
  reconcilePendingPaymentsJob,
  releaseExpiredHoldsJob,
  sendBalanceRemindersJob,
  sendPaymentRemindersJob,
} from './payment-jobs.ts';

describe('worker payment jobs (T-46, T-48)', () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let accountId: number;
  let propertyId: number;
  let unitId: number;
  let unitTypeId: number;
  let promoId: number;
  const encKeys = readKeys(`1:${randomBytes(32).toString('base64')}`);
  const sent: Email[] = [];
  const statusCalls: string[] = [];
  let gatewayPaid = false;

  const mockAdapter: PaymentGatewayAdapter = {
    code: 'xendit',
    keyFields: ['secret_key', 'callback_token'],
    async testKeys() {
      return { ok: true, message: 'ok' };
    },
    async createPaymentLink(_env, _keys, _input, now) {
      return {
        checkoutUrl: 'https://pay.example/x',
        providerTxnId: 't1',
        expiresAt: new Date(now.getTime() + 1_800_000),
      };
    },
    async getPaymentStatus(_env, _keys, invoiceNumber) {
      statusCalls.push(invoiceNumber);
      if (gatewayPaid) {
        return { status: 'paid', paidAmountIdr: 1_000_000, providerTxnId: 'gw-late-1', sanitizedPayload: { ok: true } };
      }
      return { status: 'pending' };
    },
    verifyWebhook() {
      return { ok: false, reason: 'unused' };
    },
  };
  const registry = new Map([['xendit', mockAdapter]]);

  async function sql(statement: string, values: unknown[] = []) {
    const client = await db.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
      const res = await client.query(statement, values);
      await client.query('COMMIT');
      return res.rows;
    } finally {
      client.release();
    }
  }

  before(async () => {
    db = await createTestDatabase();
    ({ accountId, propertyId } = await db.addBusiness('worker-pay'));

    const [gw] = await sql("SELECT id FROM payment_gateway_keys WHERE gateway_code = 'xendit' LIMIT 1");
    const gwId = Number(gw.id);
    const secret = createLinkSecret();
    await sql(
      `UPDATE payment_gateway_keys SET keys_enc = $1, webhook_secret_enc = $2, webhook_token_hash = $3 WHERE id = $4`,
      [
        sealValue(encKeys, JSON.stringify({ secret_key: 'xnd_development_abc', callback_token: 'tok' }), {
          table: 'payment_gateway_keys',
          column: 'keys_enc',
          accountId,
          rowId: gwId,
        }),
        sealValue(encKeys, secret.secret, {
          table: 'payment_gateway_keys',
          column: 'webhook_secret_enc',
          accountId,
          rowId: gwId,
        }),
        secret.hash,
        gwId,
      ],
    );
    const [u] = await sql('SELECT id, unit_type_id FROM units LIMIT 1');
    unitId = Number(u.id);
    unitTypeId = Number(u.unit_type_id);
    const [p] = await sql('SELECT id FROM promo_codes LIMIT 1');
    promoId = Number(p.id);
    await sql(
      `INSERT INTO users (account_id, name, email, role, password_hash, email_2fa_enabled_at)
       VALUES ($1, 'Owner', 'owner-worker@example.test', 'owner', 'none', NOW())`,
      [accountId],
    );
  });

  after(() => db.drop());

  test('T-46 and T-48 send M02 after 3 min, release hold at 45 min, and check gateway status at 10:35, 11:00 and 16:30', async () => {
    const start = new Date('2027-03-01T10:00:00Z');
    const linkEnd = new Date('2027-03-01T10:30:00Z');
    const holdEnd = new Date('2027-03-01T10:45:00Z');

    await sql('UPDATE promo_codes SET uses_count = 1 WHERE id = $1', [promoId]);
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email, whatsapp_e164)
       VALUES ($1, 'Sari Dewi', 'sari@example.test', '+6281234567890') RETURNING id`,
      [accountId],
    );
    const [resv] = await sql(
      `INSERT INTO reservations (
         account_id, property_id, guest_id, promo_code_id, reference, status, payment_status,
         hold_kind, hold_expires_at, total_idr, amount_due_now_idr, price_snapshot, policy_snapshot, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, 'RZV-2027-00099', 'hold', 'unpaid', 'web', $5, 1000000, 1000000, '{}'::jsonb, '{}'::jsonb, $6, $6)
       RETURNING id`,
      [accountId, propertyId, Number(guest.id), promoId, holdEnd, start],
    );
    const reservationId = Number(resv.id);

    const [item] = await sql(
      `INSERT INTO reservation_items (account_id, reservation_id, unit_id, unit_type_id, check_in, check_out, nights, adults, accommodation_idr)
       VALUES ($1, $2, $3, $4, '2027-04-01', '2027-04-03', 2, 2, 1000000) RETURNING id`,
      [accountId, reservationId, unitId, unitTypeId],
    );
    const itemId = Number(item.id);

    await sql(
      `INSERT INTO unit_nights (account_id, unit_id, night_date, kind, hold_kind, reservation_item_id, hold_expires_at)
       VALUES ($1, $2, '2027-04-01', 'hold', 'web', $3, $4), ($1, $2, '2027-04-02', 'hold', 'web', $3, $4)`,
      [accountId, unitId, itemId, holdEnd],
    );

    const [sched] = await sql(
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date)
       VALUES ($1, $2, 1, 'Full payment', 1000000, '2027-03-01') RETURNING id`,
      [accountId, reservationId],
    );

    await sql(
      `INSERT INTO payments (account_id, reservation_id, payment_schedule_id, invoice_number, provider, amount_idr, status, checkout_url, expires_at, created_at)
       VALUES ($1, $2, $3, 'RZV-2027-00099-P1', 'xendit', 1000000, 'pending', 'https://pay.example/rzv-99', $4, $5)`,
      [accountId, reservationId, Number(sched.id), linkEnd, start],
    );

    const sendEmail = async (m: Email) => {
      sent.push(m);
    };

    // At 10:02 (2 min): no reminder yet.
    assert.equal((await sendPaymentRemindersJob(db.pool, sendEmail, new Date('2027-03-01T10:02:00Z'))).sent, 0);
    // At 10:04 (>3 min): sends M02 exactly once.
    assert.equal((await sendPaymentRemindersJob(db.pool, sendEmail, new Date('2027-03-01T10:04:00Z'))).sent, 1);
    assert.equal((await sendPaymentRemindersJob(db.pool, sendEmail, new Date('2027-03-01T10:05:00Z'))).sent, 0);
    assert.ok(sent[0]?.text.includes('https://pay.example/rzv-99'));

    // At 10:34: +5m check not due yet (link ended at 10:30).
    assert.equal(
      (await reconcilePendingPaymentsJob(db.pool, encKeys, sendEmail, registry, new Date('2027-03-01T10:34:00Z')))
        .checked,
      0,
    );
    // At 10:35 (+5m): 1st gateway status check runs.
    assert.equal(
      (await reconcilePendingPaymentsJob(db.pool, encKeys, sendEmail, registry, new Date('2027-03-01T10:35:00Z')))
        .checked,
      1,
    );

    // At 10:45 (45 min): T-46 releases room, returns voucher use and marks payment link expired.
    assert.equal((await releaseExpiredHoldsJob(db.pool, holdEnd)).released, 1);
    assert.equal((await sql('SELECT status FROM reservations WHERE id = $1', [reservationId]))[0].status, 'expired');
    assert.equal(Number((await sql('SELECT uses_count FROM promo_codes WHERE id = $1', [promoId]))[0].uses_count), 0);
    assert.equal(
      (await sql("SELECT status FROM payments WHERE invoice_number = 'RZV-2027-00099-P1'"))[0].status,
      'expired',
    );
    assert.equal((await sql("SELECT 1 FROM unit_nights WHERE kind = 'hold'")).length, 0);

    // At 11:00 (+30m): 2nd gateway status check runs.
    assert.equal(
      (await reconcilePendingPaymentsJob(db.pool, encKeys, sendEmail, registry, new Date('2027-03-01T11:00:00Z')))
        .checked,
      1,
    );

    // At 16:30 (+6h): 3rd gateway status check discovers late payment -> confirms booking!
    gatewayPaid = true;
    const finalPoll = await reconcilePendingPaymentsJob(
      db.pool,
      encKeys,
      sendEmail,
      registry,
      new Date('2027-03-01T16:30:00Z'),
    );
    assert.equal(finalPoll.checked, 1);
    assert.equal(finalPoll.settled, 1);
    assert.equal(statusCalls.length, 3);
    assert.equal((await sql('SELECT status FROM reservations WHERE id = $1', [reservationId]))[0].status, 'confirmed');
    assert.ok(sent.some((m) => m.to === 'sari@example.test' && m.subject.includes('Booking confirmed')));
    assert.ok(sent.some((m) => m.to === 'owner-worker@example.test' && m.subject.includes('New booking')));
  });

  test('T-77 sends M15 on 23 Feb and 26 Feb at 09:00 hotel time, 1 alert on 27 Feb at 10:00, skips paid/cancelled, and never cancels', async () => {
    const [guest] = await sql(
      `INSERT INTO guests (account_id, full_name, email, whatsapp_e164)
       VALUES ($1, 'Made Balance', 'made-balance@example.test', '+6281234567891') RETURNING id`,
      [accountId],
    );
    const guestId = Number(guest.id);

    // 1) Confirmed booking with balance due 2027-02-26 (the active case in T-77).
    const [confirmedResv] = await sql(
      `INSERT INTO reservations (
         account_id, property_id, guest_id, reference, status, payment_status,
         total_idr, amount_due_now_idr, price_snapshot, policy_snapshot
       ) VALUES ($1, $2, $3, 'EXV-2027-00001', 'confirmed', 'deposit_paid', 3363800, 1009140, '{}'::jsonb, '{}'::jsonb)
       RETURNING id`,
      [accountId, propertyId, guestId],
    );
    const confirmedId = Number(confirmedResv.id);
    const tokenEnc = sealValue(encKeys, 'secret-booking-token-t77', {
      table: 'reservations',
      column: 'stay_portal_token_enc',
      accountId,
      rowId: confirmedId,
    });
    await sql('UPDATE reservations SET stay_portal_token_enc = $1 WHERE id = $2', [tokenEnc, confirmedId]);
    await sql(
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date, status)
       VALUES ($1, $2, 1, 'Deposit', 1009140, '2027-02-01', 'paid'),
              ($1, $2, 2, 'Balance', 2354660, '2027-02-26', 'pending')`,
      [accountId, confirmedId],
    );

    // 2) Cancelled booking with a pending schedule due 2027-02-26 (4.3.7: must get NO reminder and NO alert).
    const [cancelledResv] = await sql(
      `INSERT INTO reservations (
         account_id, property_id, guest_id, reference, status, payment_status,
         total_idr, amount_due_now_idr, price_snapshot, policy_snapshot
       ) VALUES ($1, $2, $3, 'EXV-2027-00002', 'cancelled', 'unpaid', 2000000, 0, '{}'::jsonb, '{}'::jsonb)
       RETURNING id`,
      [accountId, propertyId, guestId],
    );
    await sql(
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date, status)
       VALUES ($1, $2, 2, 'Balance', 2000000, '2027-02-26', 'pending')`,
      [accountId, Number(cancelledResv.id)],
    );

    const m15Emails: Email[] = [];
    const sendEmail = async (m: Email) => {
      m15Emails.push(m);
    };

    // Asia/Makassar is UTC+8: 09:00 local = 01:00Z, 10:00 local = 02:00Z.
    // 22 Feb 09:00 (4 days before): nothing.
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-22T01:00:00Z'))).sent,
      0,
    );
    // 23 Feb 08:00 (wrong hour): nothing.
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-23T00:00:00Z'))).sent,
      0,
    );
    // 23 Feb 09:00 (3 days before): sends 1 M15 (and repeat at 09:30 sends 0).
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-23T01:00:00Z'))).sent,
      1,
    );
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-23T01:30:00Z'))).sent,
      0,
    );

    // 26 Feb 09:00 (due date): sends 2nd M15 (repeat sends 0). No overdue alert yet at 10:00.
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-26T01:00:00Z'))).sent,
      1,
    );
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-26T01:20:00Z'))).sent,
      0,
    );
    assert.equal((await alertOverdueBalancesJob(db.pool, new Date('2027-02-26T02:00:00Z'))).alerted, 0);

    // 27 Feb 09:00 (before 10:00): no overdue alert yet.
    assert.equal((await alertOverdueBalancesJob(db.pool, new Date('2027-02-27T01:00:00Z'))).alerted, 0);
    // 27 Feb 10:00 (day after due date at 10:00): creates 1 staff alert.
    assert.equal((await alertOverdueBalancesJob(db.pool, new Date('2027-02-27T02:00:00Z'))).alerted, 1);
    // 28 Feb 10:00: no duplicate alert and no more M15s.
    assert.equal((await alertOverdueBalancesJob(db.pool, new Date('2027-02-28T02:00:00Z'))).alerted, 0);
    assert.equal(
      (await sendBalanceRemindersJob(db.pool, encKeys, sendEmail, new Date('2027-02-28T01:00:00Z'))).sent,
      0,
    );

    assert.equal(m15Emails.length, 2);
    assert.ok(m15Emails.every((m) => m.to === 'made-balance@example.test' && m.text.includes('EXV-2027-00001')));
    assert.ok(m15Emails.every((m) => m.text.includes('secret-booking-token-t77')));
    assert.ok(m15Emails.every((m) => !m.text.includes('EXV-2027-00002')));

    const alerts = await sql(
      "SELECT reservation_id, alert_type FROM staff_alerts WHERE alert_type = 'balance_overdue'",
    );
    assert.equal(alerts.length, 1);
    assert.equal(Number(alerts[0].reservation_id), confirmedId);

    // 4.3.9: booking is STILL confirmed (never auto-cancelled).
    const [afterStatus] = await sql('SELECT status FROM reservations WHERE id = $1', [confirmedId]);
    assert.equal(afterStatus.status, 'confirmed');
  });
});
