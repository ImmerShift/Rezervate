// End-to-end payment gateway settings (B135/B36/B37), payment links (A05/A07), webhooks (H01), status (A06) and hold cancel (A10).
// Covers T-36 to T-45, T-47, T-49, T-159, T-160, T-169, T-172, T-173 and T-174 against a real database.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import {
  createMidtransAdapter,
  createXenditAdapter,
  DEV_TURNSTILE_TOKEN,
  type PaymentGatewayAdapter,
} from '@rezervate/integrations';
import { emailWait, triesOf } from '../staff/try-limit.ts';
import { startTestServer } from '../testing.ts';

describe('payment gateway settings, checkout links and webhooks (Build 08)', () => {
  let clock = new Date('2027-02-01T10:00:00Z');
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let gardenTypeId: number;
  let flexPlanId: number;
  let ipSeq = 100;
  let gatewayDown = false;
  let linkCounter = 0;

  const nextIp = () => `198.51.100.${++ipSeq}`;

  const realXendit = createXenditAdapter();
  const realMidtrans = createMidtransAdapter();

  const makeMockAdapter = (base: PaymentGatewayAdapter, urlHost: string): PaymentGatewayAdapter => ({
    code: base.code,
    keyFields: base.keyFields,
    async testKeys(_env, keys) {
      if (gatewayDown) throw new Error('gateway timeout');
      const firstVal = Object.values(keys)[0] ?? '';
      if (firstVal.includes('bad')) return { ok: false, message: 'Rejected by gateway' };
      return { ok: true, message: `Connected to ${base.code}.` };
    },
    async createPaymentLink(_env, _keys, input, now) {
      if (gatewayDown) throw new Error('gateway timeout');
      return {
        checkoutUrl: `https://${urlHost}/pay/${++linkCounter}/${encodeURIComponent(input.invoiceNumber)}`,
        providerTxnId: `${base.code}-txn-${linkCounter}`,
        expiresAt: new Date(now.getTime() + input.durationSeconds * 1000),
      };
    },
    async getPaymentStatus() {
      return { status: 'pending' };
    },
    verifyWebhook: base.verifyWebhook.bind(base),
  });

  const xenditKeys = { secret_key: 'xnd_development_secret_abc9876', callback_token: 'cb_token_xendit_secret_4321' };
  const midtransKeys = { server_key: 'SB-Mid-server-secret-5555', client_key: 'SB-Mid-client-public-6666' };
  let xenditWebhookPath = '';
  let midtransWebhookPath = '';

  before(async () => {
    const registry = new Map<string, PaymentGatewayAdapter>([
      ['xendit', makeMockAdapter(realXendit, 'checkout.xendit.example')],
      ['midtrans', makeMockAdapter(realMidtrans, 'app.midtrans.example')],
    ]);
    app = await startTestServer(() => clock, { paymentGateways: registry, withSampleBooking: false });
    hotel = app.a.propertyId;

    for (const table of [
      'unit_nights',
      'iot_commands',
      'iot_unit_devices',
      'iot_integrations',
      'department_issues',
      'department_notification_rules',
      'staff_alerts',
      'folio_lines',
      'charge_categories',
      'payments',
      'payment_gateway_keys',
      'receipt_numbers',
      'consents',
      'payment_schedules',
      'reservation_addons',
      'reservation_item_nights',
      'reservation_items',
      'reservations',
      'idempotency_keys',
      'reference_numbers',
      'guests',
      'unit_photos',
      'blocks',
      'unit_links',
      'rate_plan_date_overrides',
      'unit_rate_plans',
      'season_rates',
      'date_overrides',
      'weekday_rules',
      'rate_plans',
      'policies',
      'addons',
      'promo_codes',
      'units',
      'unit_types',
    ]) {
      await app.sql(`DELETE FROM ${table} WHERE account_id = $1`, [app.a.accountId]);
    }
    await app.sql("UPDATE accounts SET reference_prefix = 'EXV' WHERE id = $1", [app.a.accountId]);
    await app.sql('UPDATE properties SET onboarding_completed_at = NOW() WHERE id = $1', [hotel]);
    await app.redis.del(triesOf('paykeys', app.a.accountId, 'owner@example.test'));

    const [ownerRow] = await app.sql("SELECT id FROM users WHERE role = 'owner' AND email = 'owner@example.test'");
    assert.ok(ownerRow.id);

    const garden = await app.ask('owner', 'POST', '/admin/room-types', {
      property_id: hotel,
      code: 'GARDEN',
      name: 'Garden Villa',
      inventory_mode: 'pooled',
      bedrooms: 1,
      bathrooms: 1,
      guests_included: 2,
      max_guests: 3,
      base_rate_idr: 1_000_000,
    });
    assert.equal(garden.statusCode, 201, garden.body);
    gardenTypeId = garden.json().id;
    const gv1 = (
      await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: 'GV1',
        name: 'Garden Villa 1',
      })
    ).json().id;

    const flexPol = (
      await app.ask('owner', 'POST', '/admin/policies', {
        property_id: hotel,
        code: 'FLEX14',
        name: 'Flexible 14 days',
        preset: 'flexible',
        windows: [{ days_before: 14, refund_percent: 100 }],
        deposit_percent: 30,
        balance_due_days: 14,
        description: 'Free cancel until 14 days before arrival.',
      })
    ).json().id;

    flexPlanId = (
      await app.ask('owner', 'POST', '/admin/rate-plans', {
        property_id: hotel,
        policy_id: flexPol,
        code: 'FLEX',
        name: 'Flexible Rate',
        derivation_type: 'none',
        derivation_value: 0,
        meals_included: 'breakfast',
        room_ids: [gv1],
      })
    ).json().id;

    await app.ask('owner', 'POST', '/admin/vouchers', {
      property_id: hotel,
      code: 'SAVE10',
      discount_type: 'percent',
      discount_value: 10,
      min_nights: 1,
      max_uses: 1,
    });
  });

  after(() => app.stop());

  async function requestPaymentCode(): Promise<string> {
    clock = new Date(clock.getTime() + 65_000);
    // Redis TTL uses wall clock; clear the 60s wait key in tests between simulated clock jumps.
    await app.redis.del(emailWait('paykeys', app.a.accountId, 'owner@example.test'));
    const beforeLen = app.sent.length;
    const res = await app.ask('owner', 'POST', '/admin/settings/payment/code', {});
    assert.equal(res.statusCode, 200, res.body);
    const mail = app.sent[beforeLen];
    const match = /\b(\d{6})\b/.exec(mail?.text ?? '');
    assert.ok(match?.[1], 'expected 6-digit code in email');
    return match[1];
  }

  const bookStay = async (checkIn: string, checkOut: string, email: string, voucherCode?: string) => {
    const q = (
      await app.ask(null, 'POST', '/public/quote', {
        check_in: checkIn,
        check_out: checkOut,
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
        ...(voucherCode ? { voucher_code: voucherCode } : {}),
      })
    ).json();
    const res = await app.ask(
      null,
      'POST',
      '/public/bookings',
      {
        check_in: checkIn,
        check_out: checkOut,
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
        ...(voucherCode ? { voucher_code: voucherCode } : {}),
        full_name: 'Ana Dewi',
        email,
        phone: '+6281234567890',
        accept_terms: true,
        expected_total_idr: q.total_idr,
        turnstile_token: DEV_TURNSTILE_TOKEN,
      },
      'hotel-a',
      { 'idempotency-key': randomUUID(), 'x-forwarded-for': nextIp() },
    );
    return { quote: q, res };
  };

  test('T-159 T-160 T-169 T-172 owner saves gateway keys with fresh 2FA, tests keys, gets M13, test banner shows and no key leaks', async () => {
    // Non-owner cannot list or change payment gateways.
    assert.equal((await app.ask('manager', 'GET', '/admin/settings/payment/gateways')).statusCode, 403);

    const list = await app.ask('owner', 'GET', '/admin/settings/payment/gateways');
    assert.equal(list.statusCode, 200);
    assert.deepEqual(
      list.json().gateways.map((g: { code: string }) => g.code),
      ['midtrans', 'xendit'],
    );

    // Unknown gateway rejected.
    const code1 = await requestPaymentCode();
    const badGw = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'unknown_pay',
      keys: { secret_key: '123456' },
      code: code1,
    });
    assert.equal(badGw.statusCode, 400);
    assert.equal(badGw.json().code, 'GATEWAY_UNKNOWN');

    // Wrong 2FA code rejected.
    const wrongCode = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'xendit',
      keys: xenditKeys,
      code: '999999',
    });
    assert.equal(wrongCode.statusCode, 400);
    assert.equal(wrongCode.json().code, 'CODE_WRONG');

    // Valid fresh 2FA saves keys, returns last-4 hints only and sends M13 to owners.
    const sentBefore = app.sent.length;
    const saved = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'xendit',
      keys: xenditKeys,
      code: code1,
    });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.equal(saved.json().saved, true);
    assert.deepEqual(saved.json().key_hints, { secret_key: '9876', callback_token: '4321' });
    xenditWebhookPath = new URL(saved.json().webhook_url).pathname.replace(/^\/api/, '');
    assert.ok(app.sent.slice(sentBefore).some((m) => m.subject.includes('keys changed')));

    // Reusing the same consumed 2FA code fails (T-159).
    const reused = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'xendit',
      keys: xenditKeys,
      code: code1,
    });
    assert.equal(reused.statusCode, 400);
    assert.equal(reused.json().code, 'CODE_WRONG');

    // Test saved keys (7.4.3).
    const tested = await app.ask('owner', 'POST', '/admin/settings/payment/test', {});
    assert.equal(tested.statusCode, 200);
    assert.equal(tested.json().ok, true);

    // Test banner shows on staff (/admin/me) and guest (A01) pages while in sandbox (7.4.5, T-160).
    assert.equal((await app.ask('owner', 'GET', '/admin/me')).json().payment_test_mode, true);
    assert.equal((await app.ask(null, 'GET', '/public/hotel')).json().payment_test_mode, true);

    // T-169: verify no key text exists in activity_logs or message_logs.
    const logs = await app.sql('SELECT metadata_redacted::text AS m FROM activity_logs');
    const msgs = await app.sql('SELECT error_message FROM message_logs');
    const dump = JSON.stringify([logs, msgs, app.sent]);
    assert.equal(dump.includes(xenditKeys.secret_key), false);
    assert.equal(dump.includes(xenditKeys.callback_token), false);
  });

  test('T-36 T-37 T-38 gateway outage keeps hold, A07 supersedes links up to 5 and refuses < 2 min left', async () => {
    // T-37: gateway down during A05 -> 503 PAYMENT_PROVIDER_DOWN, hold stays active.
    gatewayDown = true;
    const { res } = await bookStay('2027-03-10', '2027-03-12', 'outage@example.test');
    assert.equal(res.statusCode, 503, res.body);
    assert.equal(res.json().code, 'PAYMENT_PROVIDER_DOWN');
    const token = res.json().booking_token as string;
    const ref = res.json().reference as string;
    assert.ok(token.length >= 20);

    // Gateway recovers -> A07 creates up to 4 more attempts (total 5 including the failed attempt -> 5 links max).
    // Note: failed attempt counted as #1, so 4 more succeed (#2..#5) and the 6th returns TOO_MANY_ATTEMPTS!
    gatewayDown = false;
    for (let i = 0; i < 4; i++) {
      const retry = await app.ask(null, 'POST', `/public/bookings/${token}/pay`, {}, 'hotel-a', {
        'idempotency-key': randomUUID(),
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.ok((retry.json().payment_url as string).includes('checkout.xendit.example'));
    }

    const sixth = await app.ask(null, 'POST', `/public/bookings/${token}/pay`, {}, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(sixth.statusCode, 409);
    assert.equal(sixth.json().code, 'TOO_MANY_ATTEMPTS');

    // Verify earlier pending links were marked superseded and only 1 link remains pending.
    const payRows = await app.sql(
      `SELECT p.status FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1 ORDER BY p.id`,
      [ref],
    );
    assert.equal(payRows.filter((r) => r.status === 'pending').length, 1);
    assert.equal(payRows.filter((r) => r.status === 'superseded').length, 3);

    // T-36: fresh booking, advance clock 44 minutes (1 min left on hold) -> A07 refuses with HOLD_ENDED.
    const b2 = await bookStay('2027-03-15', '2027-03-17', 'late-link@example.test');
    assert.equal(b2.res.statusCode, 201, b2.res.body);
    const token2 = b2.res.json().booking_token as string;
    clock = new Date(clock.getTime() + 44 * 60 * 1000);
    const tooLate = await app.ask(null, 'POST', `/public/bookings/${token2}/pay`, {}, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(tooLate.statusCode, 409);
    assert.equal(tooLate.json().code, 'HOLD_ENDED');
    // Move past expiry so room frees up.
    clock = new Date(clock.getTime() + 5 * 60 * 1000);
  });

  test('T-39 T-40 T-41 T-42 T-43 T-49 T-173 webhook security, amount mismatch M09, atomic confirm M01/M17, idempotency and A06 result', async () => {
    const { res } = await bookStay('2027-04-01', '2027-04-03', 'ana@example.test');
    assert.equal(res.statusCode, 201, res.body);
    const token = res.json().booking_token as string;
    const ref = res.json().reference as string;
    assert.ok((res.json().payment_url as string).includes('checkout.xendit.example'));

    const [payRow] = await app.sql(
      `SELECT p.invoice_number, p.amount_idr FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref],
    );
    const invoice = payRow.invoice_number as string;
    const amount = Number(payRow.amount_idr);

    // T-40: wrong callback token -> 401 and zero change.
    const badSig = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'x1', external_id: invoice, status: 'PAID', paid_amount: amount },
      'hotel-a',
      { 'x-callback-token': 'wrong_token' },
    );
    assert.equal(badSig.statusCode, 401);

    // T-40: timestamp drift > 300s -> 401.
    const staleSig = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'x1', external_id: invoice, status: 'PAID', paid_amount: amount },
      'hotel-a',
      {
        'x-callback-token': xenditKeys.callback_token,
        'x-callback-timestamp': new Date(clock.getTime() - 400_000).toISOString(),
      },
    );
    assert.equal(staleSig.statusCode, 401);

    // T-42: lower paid amount -> 200, payment stays pending, staff alert created and M09 emailed.
    const sentBeforeMismatch = app.sent.length;
    const underpaid = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'x2', external_id: invoice, status: 'PAID', paid_amount: amount - 50_000 },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
    assert.equal(underpaid.statusCode, 200);
    assert.ok(app.sent.slice(sentBeforeMismatch).some((m) => m.subject.includes('mismatch')));
    const [stillPending] = await app.sql('SELECT status FROM payments WHERE invoice_number = $1', [invoice]);
    assert.equal(stillPending.status, 'pending');

    // T-43 & T-39: valid paid webhook (including synthetic card fields that must be stripped!).
    const sentBeforeConfirm = app.sent.length;
    const paidPayload = {
      id: 'x-paid-1',
      external_id: invoice,
      status: 'PAID',
      paid_amount: amount,
      masked_card: '4111-1111-1111-1111',
      credit_card_token: 'tok_secret',
      note: 'card 4111222233334444',
    };
    const confirmed = await app.ask(null, 'POST', xenditWebhookPath, paidPayload, 'hotel-a', {
      'x-callback-token': xenditKeys.callback_token,
      'x-callback-timestamp': clock.toISOString(),
    });
    assert.equal(confirmed.statusCode, 200);

    // T-41: repeat exact webhook -> 200 and still only 1 payment folio line!
    const repeat = await app.ask(null, 'POST', xenditWebhookPath, paidPayload, 'hotel-a', {
      'x-callback-token': xenditKeys.callback_token,
    });
    assert.equal(repeat.statusCode, 200);

    const [resvRow] = await app.sql('SELECT id, status, payment_status FROM reservations WHERE reference = $1', [ref]);
    assert.equal(resvRow.status, 'confirmed');
    assert.equal(resvRow.payment_status, 'deposit_paid');

    const nightKinds = await app.sql(
      `SELECT un.kind FROM unit_nights un JOIN reservation_items ri ON ri.id = un.reservation_item_id WHERE ri.reservation_id = $1`,
      [resvRow.id],
    );
    assert.ok(nightKinds.length === 2 && nightKinds.every((n) => n.kind === 'confirmed'));

    const payFolio = await app.sql(
      `SELECT receipt_number, amount_idr FROM folio_lines WHERE reservation_id = $1 AND line_type = 'payment'`,
      [resvRow.id],
    );
    assert.equal(payFolio.length, 1);
    assert.match(payFolio[0].receipt_number, /^EXV-RCP-2027-00001$/);

    // T-39: no card number stored in raw_webhook_payload.
    const [storedPay] = await app.sql(
      'SELECT raw_webhook_payload::text AS raw FROM payments WHERE invoice_number = $1',
      [invoice],
    );
    assert.equal((storedPay.raw as string).includes('4111'), false);

    // M01 to guest and M17 to staff sent.
    const confirmMails = app.sent.slice(sentBeforeConfirm);
    assert.ok(confirmMails.some((m) => m.to === 'ana@example.test' && m.subject.includes(ref)));
    assert.ok(confirmMails.some((m) => m.subject.includes(`New booking ${ref}`)));

    // T-49: A06 returns masked email, receipt and amounts; unknown token returns 404 LINK_INVALID.
    const statusRes = await app.ask(null, 'GET', `/public/bookings/${token}`);
    assert.equal(statusRes.statusCode, 200, statusRes.body);
    assert.equal(statusRes.json().status, 'confirmed');
    assert.equal(statusRes.json().guest_email_masked, 'a***@example.test');
    assert.equal(statusRes.json().receipts.length, 1);
    assert.equal(statusRes.json().paid_idr, amount);

    const noToken = await app.ask(null, 'GET', '/public/bookings/invalid-token-12345');
    assert.equal(noToken.statusCode, 404);
    assert.equal(noToken.json().code, 'LINK_INVALID');
  });

  test('T-44 T-45 late payments on expired holds confirm if free, or set paid_needs_rebooking + M08 if room taken', async () => {
    // T-44: book, let hold expire, room stays free -> late webhook confirms!
    const b1 = await bookStay('2027-05-01', '2027-05-03', 'late-free@example.test');
    assert.equal(b1.res.statusCode, 201);
    const ref1 = b1.res.json().reference as string;
    const [p1] = await app.sql(
      `SELECT p.invoice_number, p.amount_idr FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref1],
    );
    clock = new Date(clock.getTime() + 50 * 60 * 1000);
    // Trigger lazy expiry via A06.
    const expiredView = await app.ask(null, 'GET', `/public/bookings/${b1.res.json().booking_token}`);
    assert.equal(expiredView.json().status, 'expired');

    const lateOk = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'late-1', external_id: p1.invoice_number, status: 'PAID', paid_amount: Number(p1.amount_idr) },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
    assert.equal(lateOk.statusCode, 200);
    const [r1] = await app.sql('SELECT status FROM reservations WHERE reference = $1', [ref1]);
    assert.equal(r1.status, 'confirmed');

    // T-45: book, let hold expire, another guest books the room -> late webhook sets paid_needs_rebooking + sends M08!
    const b2 = await bookStay('2027-05-10', '2027-05-12', 'late-taken@example.test');
    assert.equal(b2.res.statusCode, 201);
    const ref2 = b2.res.json().reference as string;
    const token2 = b2.res.json().booking_token as string;
    const [p2] = await app.sql(
      `SELECT p.invoice_number, p.amount_idr FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref2],
    );
    clock = new Date(clock.getTime() + 50 * 60 * 1000);
    // Another guest grabs the single Garden Villa for 10..12 May (auto-expiring b2).
    const taker = await bookStay('2027-05-10', '2027-05-12', 'taker@example.test');
    assert.equal(taker.res.statusCode, 201);

    const sentBeforeM08 = app.sent.length;
    const lateTaken = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'late-2', external_id: p2.invoice_number, status: 'PAID', paid_amount: Number(p2.amount_idr) },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
    assert.equal(lateTaken.statusCode, 200);
    const view2 = await app.ask(null, 'GET', `/public/bookings/${token2}`);
    assert.equal(view2.json().status, 'paid_needs_rebooking');
    assert.ok(app.sent.slice(sentBeforeM08).some((m) => m.subject.includes('Room needed')));
  });

  test('T-47 guest cancels unpaid hold via A10, freeing room, returning voucher use and closing payment link', async () => {
    const b = await bookStay('2027-06-01', '2027-06-03', 'cancel-me@example.test', 'SAVE10');
    assert.equal(b.res.statusCode, 201, b.res.body);
    const token = b.res.json().booking_token as string;
    const ref = b.res.json().reference as string;

    const [vBefore] = await app.sql("SELECT uses_count FROM promo_codes WHERE code = 'SAVE10'");
    assert.equal(Number(vBefore.uses_count), 1);

    const cancelled = await app.ask(null, 'POST', `/public/bookings/${token}/requests`, {
      type: 'cancel',
      message: 'Plans changed',
    });
    assert.equal(cancelled.statusCode, 200, cancelled.body);
    assert.equal(cancelled.json().status, 'cancelled');

    const [vAfter] = await app.sql("SELECT uses_count FROM promo_codes WHERE code = 'SAVE10'");
    assert.equal(Number(vAfter.uses_count), 0);

    const [payAfter] = await app.sql(
      `SELECT p.status FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref],
    );
    assert.equal(payAfter.status, 'expired');

    // Room is free again for another guest immediately.
    const rebook = await bookStay('2027-06-01', '2027-06-03', 'next-guest@example.test', 'SAVE10');
    assert.equal(rebook.res.statusCode, 201, rebook.res.body);
  });

  test('T-174 switching gateway keeps existing open link on the old gateway while new bookings use the new gateway', async () => {
    // Booking 1 created while Xendit is active.
    const b1 = await bookStay('2027-07-01', '2027-07-03', 'gw-old@example.test');
    assert.equal(b1.res.statusCode, 201);
    const ref1 = b1.res.json().reference as string;
    assert.ok((b1.res.json().payment_url as string).includes('checkout.xendit.example'));
    const [p1] = await app.sql(
      `SELECT p.invoice_number, p.amount_idr FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref1],
    );

    // Owner switches active gateway to Midtrans.
    const code = await requestPaymentCode();
    const switched = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'midtrans',
      keys: midtransKeys,
      code,
    });
    assert.equal(switched.statusCode, 200, switched.body);
    midtransWebhookPath = new URL(switched.json().webhook_url).pathname.replace(/^\/api/, '');

    // Booking 2 created while Midtrans is active.
    const b2 = await bookStay('2027-07-10', '2027-07-12', 'gw-new@example.test');
    assert.equal(b2.res.statusCode, 201);
    const ref2 = b2.res.json().reference as string;
    assert.ok((b2.res.json().payment_url as string).includes('app.midtrans.example'));
    const [p2] = await app.sql(
      `SELECT p.invoice_number, p.amount_idr FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.reference = $1`,
      [ref2],
    );

    // Old Xendit webhook still settles booking 1!
    const settleOld = await app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: 'x-old-1', external_id: p1.invoice_number, status: 'PAID', paid_amount: Number(p1.amount_idr) },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
    assert.equal(settleOld.statusCode, 200);
    assert.equal(
      (await app.sql('SELECT status FROM reservations WHERE reference = $1', [ref1]))[0].status,
      'confirmed',
    );

    // New Midtrans webhook settles booking 2!
    const gross = `${Number(p2.amount_idr)}.00`;
    const sig = createHash('sha512').update(`${p2.invoice_number}200${gross}${midtransKeys.server_key}`).digest('hex');
    const settleNew = await app.ask(
      null,
      'POST',
      midtransWebhookPath,
      {
        order_id: p2.invoice_number,
        status_code: '200',
        gross_amount: gross,
        transaction_status: 'settlement',
        transaction_id: 'mid-new-1',
        signature_key: sig,
      },
      'hotel-a',
    );
    assert.equal(settleNew.statusCode, 200);
    assert.equal(
      (await app.sql('SELECT status FROM reservations WHERE reference = $1', [ref2]))[0].status,
      'confirmed',
    );
  });
});
