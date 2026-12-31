// Unit tests for Xendit and Midtrans gateway adapters, signature verification and card data scrubbing (3.5.8, 3.5.9, 7.6.1).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import { createMidtransAdapter, createXenditAdapter, stripCardData } from './payment-gateway.ts';

describe('payment gateway adapters', () => {
  const now = new Date('2027-03-01T10:00:00Z');

  test('T-39 strips card fields and masks 13-19 digit PAN numbers from webhook payloads', () => {
    const cleaned = stripCardData({
      id: 'txn_123',
      status: 'PAID',
      amount: 1_009_140,
      masked_card: '4111-1111-1111-1111',
      credit_card_charge_id: 'cc_999',
      cvv: '123',
      note: 'Paid with card 4111111111111111 ok',
      nested: { card_brand: 'VISA', bank_code: 'BCA' },
    });
    assert.equal('masked_card' in cleaned, false);
    assert.equal('credit_card_charge_id' in cleaned, false);
    assert.equal('cvv' in cleaned, false);
    assert.equal(cleaned.note, 'Paid with card [redacted] ok');
    assert.deepEqual(cleaned.nested, { bank_code: 'BCA' });
  });

  test('T-40 7.6.1 Xendit verifies callback token and rejects drift > 300s', () => {
    const xendit = createXenditAdapter();
    const keys = { secret_key: 'xnd_development_test123', callback_token: 'cb_secret_token_12345' };
    const body = { id: 'inv_1', external_id: 'EXV-2027-00001-P1', status: 'PAID', paid_amount: 1_009_140 };

    const ok = xendit.verifyWebhook(
      keys,
      { 'x-callback-token': 'cb_secret_token_12345', 'x-callback-timestamp': now.toISOString() },
      body,
      now,
    );
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.invoiceNumber, 'EXV-2027-00001-P1');
      assert.equal(ok.paidAmountIdr, 1_009_140);
      assert.equal(ok.status, 'paid');
    }

    assert.equal(xendit.verifyWebhook(keys, { 'x-callback-token': 'wrong' }, body, now).ok, false);

    const stale = new Date(now.getTime() - 301_000).toISOString();
    assert.equal(
      xendit.verifyWebhook(
        keys,
        { 'x-callback-token': 'cb_secret_token_12345', 'x-callback-timestamp': stale },
        body,
        now,
      ).ok,
      false,
    );
  });

  test('T-40 7.6.1 Midtrans verifies SHA-512 signature_key and rejects wrong signature', () => {
    const midtrans = createMidtransAdapter();
    const keys = { server_key: 'SB-Mid-server-secret123', client_key: 'SB-Mid-client-123' };
    const sig = createHash('sha512').update(`EXV-2027-00001-P12001009140.00${keys.server_key}`).digest('hex');
    const body = {
      order_id: 'EXV-2027-00001-P1',
      status_code: '200',
      gross_amount: '1009140.00',
      transaction_status: 'settlement',
      transaction_id: 'mid-txn-1',
      signature_key: sig,
    };

    const ok = midtrans.verifyWebhook(keys, {}, body, now);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.paidAmountIdr, 1_009_140);
      assert.equal(ok.status, 'paid');
    }

    assert.equal(midtrans.verifyWebhook(keys, {}, { ...body, signature_key: 'bad' }, now).ok, false);
  });

  test('3.5.22 Midtrans "pending" and "challenge" are not a result, only an accepted card is paid', () => {
    const midtrans = createMidtransAdapter();
    const keys = { server_key: 'SB-Mid-server-secret123', client_key: 'SB-Mid-client-123' };
    const statusOf = (transaction_status: string, fraud_status: string) => {
      const signature_key = createHash('sha512').update(`INV-1200100000.00${keys.server_key}`).digest('hex');
      const body = { order_id: 'INV-1', status_code: '200', gross_amount: '100000.00', signature_key };
      const out = midtrans.verifyWebhook(keys, {}, { ...body, transaction_status, fraud_status }, now);
      return out.ok ? out.status : out.reason;
    };
    assert.equal(statusOf('pending', 'accept'), 'pending');
    assert.equal(statusOf('capture', 'challenge'), 'pending');
    assert.equal(statusOf('capture', 'accept'), 'paid');
    assert.equal(statusOf('capture', 'deny'), 'failed');
    assert.equal(statusOf('cancel', 'accept'), 'failed');
    assert.equal(statusOf('expire', ''), 'expired');
  });
});
