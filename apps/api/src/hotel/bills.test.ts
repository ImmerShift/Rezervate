// End-to-end tests for Build 09: bill lines (C12 to C15), receipts PDF (A08) and balance payments (A06, A07, H01).
// Covers T-74, T-75, T-76, T-78, T-95, T-96, T-97, T-98, T-228, T-229 and T-238 against real PostgreSQL + Redis.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { buildReceiptPdf, type ReceiptPdfInput } from '@rezervate/domain';
import { createXenditAdapter, DEV_TURNSTILE_TOKEN, type PaymentGatewayAdapter } from '@rezervate/integrations';
import { emailWait } from '../staff/try-limit.ts';
import { startTestServer } from '../testing.ts';

describe('Build 09: bill lines, receipts and balance payments', () => {
  let clock = new Date('2027-02-01T10:00:00Z');
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let gardenTypeId: number;
  let flexPlanId: number;
  let pickupAddonId: number;
  let ipSeq = 10;
  let linkCounter = 0;
  let lastReturnUrl = '';
  let failPdfRender = false;

  const nextIp = () => `198.51.101.${++ipSeq}`;
  const xenditKeys = { secret_key: 'xnd_development_secret_b9_1111', callback_token: 'cb_token_b9_2222' };
  let xenditWebhookPath = '';

  const realXendit = createXenditAdapter();
  const mockXendit: PaymentGatewayAdapter = {
    code: 'xendit',
    keyFields: realXendit.keyFields,
    async testKeys() {
      return { ok: true, message: 'Connected to xendit.' };
    },
    async createPaymentLink(_env, _keys, input, now) {
      lastReturnUrl = input.returnUrl;
      return {
        checkoutUrl: `https://checkout.xendit.example/b9/${++linkCounter}/${encodeURIComponent(input.invoiceNumber)}`,
        providerTxnId: `b9-txn-${linkCounter}`,
        expiresAt: new Date(now.getTime() + input.durationSeconds * 1000),
      };
    },
    async getPaymentStatus() {
      return { status: 'pending' };
    },
    verifyWebhook: realXendit.verifyWebhook.bind(realXendit),
  };

  async function sendWebhookPaid(invoiceNumber: string, amountIdr: number, txnId = `tx-${randomUUID()}`) {
    return app.ask(
      null,
      'POST',
      xenditWebhookPath,
      { id: txnId, external_id: invoiceNumber, status: 'PAID', paid_amount: amountIdr },
      'hotel-a',
      { 'x-callback-token': xenditKeys.callback_token },
    );
  }

  async function createConfirmedBooking(opts: {
    checkIn: string;
    checkOut: string;
    email: string;
    fullName: string;
    locale?: 'en' | 'id';
    withExtra?: boolean;
  }) {
    const quotePayload = {
      check_in: opts.checkIn,
      check_out: opts.checkOut,
      adults: 2,
      child_ages: [],
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      extras: opts.withExtra ? [{ addon_id: pickupAddonId, quantity: 1 }] : [],
      pay_full: false,
      locale: opts.locale ?? 'en',
    };
    const q = await app.ask(null, 'POST', '/public/quote', quotePayload);
    assert.equal(q.statusCode, 200, q.body);
    const total = q.json().total_idr as number;

    const b = await app.ask(
      null,
      'POST',
      '/public/bookings',
      {
        ...quotePayload,
        display_currency: 'IDR',
        full_name: opts.fullName,
        email: opts.email,
        phone: '+6281234567890',
        accept_terms: true,
        expected_total_idr: total,
        turnstile_token: DEV_TURNSTILE_TOKEN,
      },
      'hotel-a',
      { 'idempotency-key': randomUUID(), 'x-forwarded-for': nextIp() },
    );
    assert.equal(b.statusCode, 201, b.body);
    const token = b.json().booking_token as string;
    const reference = b.json().reference as string;

    const [resv] = await app.sql('SELECT id FROM reservations WHERE reference = $1', [reference]);
    const reservationId = Number(resv.id);
    const [p1] = await app.sql(
      'SELECT invoice_number, amount_idr FROM payments WHERE reservation_id = $1 ORDER BY id ASC LIMIT 1',
      [reservationId],
    );
    const paid = await sendWebhookPaid(p1.invoice_number as string, Number(p1.amount_idr));
    assert.equal(paid.statusCode, 200);

    return { reservationId, reference, token, depositIdr: Number(p1.amount_idr), totalIdr: total };
  }

  before(async () => {
    const registry = new Map<string, PaymentGatewayAdapter>([['xendit', mockXendit]]);
    app = await startTestServer(() => clock, {
      paymentGateways: registry,
      skipSecondCode: true,
      withSampleBooking: false,
      renderReceiptPdf: (input: ReceiptPdfInput) => {
        if (failPdfRender) throw new Error('pdf service unavailable');
        return buildReceiptPdf(input);
      },
    });
    hotel = app.a.propertyId;

    for (const table of [
      'unit_nights',
      'iot_commands',
      'iot_unit_devices',
      'iot_integrations',
      'department_issues',
      'department_notification_rules',
      'staff_alerts',
      'refunds',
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

    await app.sql(
      `UPDATE accounts SET name = 'PT Sawah Hospitality', reference_prefix = 'EXV',
       service_charge_percent = '10.00', tax_percent = '10.00', tax_mode = 'added', tax_compounds_on_service = true
       WHERE id = $1`,
      [app.a.accountId],
    );
    await app.sql(
      `UPDATE properties SET name = 'Sawah Villas Ubud', street = 'Jl. Raya Ubud 12', kabupaten = 'Gianyar',
       province = 'Bali', postal_code = '80571', onboarding_completed_at = NOW(), settings = '{}'::jsonb
       WHERE id = $1`,
      [hotel],
    );

    await app.redis.del(emailWait('paykeys', app.a.accountId, 'owner@example.test'));
    const beforeCodeMail = app.sent.length;
    const codeRes = await app.ask('owner', 'POST', '/admin/settings/payment/code', {});
    assert.equal(codeRes.statusCode, 200, codeRes.body);
    const codeMatch = /\b(\d{6})\b/.exec(app.sent[beforeCodeMail]?.text ?? '');
    assert.ok(codeMatch?.[1], 'expected 6-digit code in email');

    const savedGw = await app.ask('owner', 'PUT', '/admin/settings/payment', {
      environment: 'sandbox',
      gateway: 'xendit',
      keys: xenditKeys,
      code: codeMatch[1],
    });
    assert.equal(savedGw.statusCode, 200, savedGw.body);
    xenditWebhookPath = new URL(savedGw.json().webhook_url).pathname.replace(/^\/api/, '');

    // Room type + 5 pooled rooms so each test gets clean dates.
    const rt = await app.ask('owner', 'POST', '/admin/room-types', {
      property_id: hotel,
      code: 'GARDEN',
      name: 'Garden Villa',
      inventory_mode: 'pooled',
      bedrooms: 1,
      bathrooms: 1,
      guests_included: 2,
      max_guests: 3,
      base_rate_idr: 1_390_000,
    });
    assert.equal(rt.statusCode, 201, rt.body);
    gardenTypeId = rt.json().id;
    const roomIds: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const rm = await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: `GV${i}`,
        name: `Garden Villa ${i}`,
      });
      assert.equal(rm.statusCode, 201, rm.body);
      roomIds.push(rm.json().id as number);
    }

    // 30% deposit, balance due 14 days before arrival.
    const pol = await app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'FLEX30',
      name: 'Flexible 30% deposit',
      preset: 'flexible',
      windows: [{ days_before: 14, refund_percent: 100 }],
      deposit_percent: 30,
      balance_due_days: 14,
      description: '30 percent deposit today, balance 14 days before arrival.',
    });
    assert.equal(pol.statusCode, 201, pol.body);

    const rp = await app.ask('owner', 'POST', '/admin/rate-plans', {
      property_id: hotel,
      policy_id: pol.json().id,
      code: 'BEST',
      name: 'Best Available',
      derivation_type: 'none',
      derivation_value: 0,
      meals_included: 'breakfast',
      room_ids: roomIds,
    });
    assert.equal(rp.statusCode, 201, rp.body);
    flexPlanId = rp.json().id;

    const ex = await app.ask('owner', 'POST', '/admin/extras', {
      property_id: hotel,
      name: 'Airport pickup',
      pricing_mode: 'per_stay',
      price_idr: 300_000,
      max_quantity: 5,
      is_public: true,
    });
    assert.equal(ex.statusCode, 201, ex.body);
    pickupAddonId = ex.json().id;
  });

  after(() => app.stop());

  test('T-228 refuses DB update/delete on folio_lines, blocks front desk reversal, and allows accountant reversal once', async () => {
    const bk = await createConfirmedBooking({
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      email: 't228@example.test',
      fullName: 'Dewi Pratama',
    });

    // Staff posts a wrong minibar charge.
    const added = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { category: 'drink', amount_idr: 100_000, quantity: 1, note: 'Minibar beer (wrong room)', part: 'B' },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(added.statusCode, 201, added.body);
    const minibarLineId = (added.json().line_ids as number[])[0] as number;

    // 11.1.4 (T-228): Direct UPDATE and DELETE in PostgreSQL must be refused even as DB owner (migrator).
    await assert.rejects(app.sql("UPDATE folio_lines SET description = 'tampered' WHERE id = $1", [minibarLineId]), {
      code: '42501',
    });
    await assert.rejects(app.sql('DELETE FROM folio_lines WHERE id = $1', [minibarLineId]), { code: '42501' });

    // 11.1.6 (T-228): Front desk (reservations), marketing, housekeeping and it_support cannot reverse a line.
    for (const deniedRole of ['reservations', 'marketing', 'housekeeping', 'it_support'] as const) {
      const denied = await app.ask(deniedRole, 'POST', `/admin/bill-lines/${minibarLineId}/reverse`, {
        reason: 'Posted to wrong room',
      });
      assert.equal(denied.statusCode, 403, `${deniedRole} must be denied reversal`);
    }

    // Accountant reverses the line -> 201, both original and reversing lines remain visible.
    const reversed = await app.ask('accountant', 'POST', `/admin/bill-lines/${minibarLineId}/reverse`, {
      reason: 'Posted to wrong room',
    });
    assert.equal(reversed.statusCode, 201, reversed.body);
    const reversalId = reversed.json().line_id as number;
    assert.ok(reversalId > minibarLineId);

    // Reversing the same line a second time is refused (C14: once only).
    const secondReverse = await app.ask('owner', 'POST', `/admin/bill-lines/${minibarLineId}/reverse`, {
      reason: 'Duplicate attempt',
    });
    assert.equal(secondReverse.statusCode, 409);

    const bill = await app.ask('accountant', 'GET', `/admin/bookings/${bk.reservationId}/bill?part=B`);
    assert.equal(bill.statusCode, 200);
    const lines = bill.json().lines as {
      id: number;
      amount_idr: number;
      reverses_line_id: number | null;
      is_reversed: boolean;
    }[];
    const orig = lines.find((l) => l.id === minibarLineId);
    const rev = lines.find((l) => l.id === reversalId);
    assert.ok(orig && rev);
    assert.equal(orig.is_reversed, true);
    assert.equal(rev.reverses_line_id, minibarLineId);
    assert.equal(rev.amount_idr, -orig.amount_idr);
  });

  test('T-229 T-238 part totals add to the whole (extras in B, room/payment in A), limits enforced, double press adds 1 line', async () => {
    const bk = await createConfirmedBooking({
      checkIn: '2027-03-16',
      checkOut: '2027-03-18',
      email: 't229@example.test',
      fullName: 'Ketut Surya',
      withExtra: true,
    });

    // T-238: amount 0 and quantity 1,000 are refused.
    const zeroAmt = await app.ask(
      'owner',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { category: 'food', amount_idr: 0, quantity: 1, note: 'Free coffee', part: 'B' },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(zeroAmt.statusCode, 400);

    const tooManyQty = await app.ask(
      'owner',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { category: 'food', amount_idr: 50_000, quantity: 1000, note: 'Too many drinks', part: 'B' },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(tooManyQty.statusCode, 400);

    // T-238 (11.1.9): double press with same idempotency-key adds 1 charge set only; mismatched payload returns 409.
    const idemKey = randomUUID();
    const validBody = { category: 'spa', amount_idr: 250_000, quantity: 2, note: 'Balinese massage', part: 'B' };
    const firstSave = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      validBody,
      'hotel-a',
      {
        'idempotency-key': idemKey,
      },
    );
    assert.equal(firstSave.statusCode, 201, firstSave.body);
    const secondSave = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      validBody,
      'hotel-a',
      {
        'idempotency-key': idemKey,
      },
    );
    assert.equal(secondSave.statusCode, 201);
    assert.deepEqual(secondSave.json(), firstSave.json());

    const mismatchKey = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { ...validBody, quantity: 3 },
      'hotel-a',
      { 'idempotency-key': idemKey },
    );
    assert.equal(mismatchKey.statusCode, 409);

    // T-229: Open All, A, B, C -> extras in B, room and payment in A, part totals sum to All.
    const billAll = await app.ask('owner', 'GET', `/admin/bookings/${bk.reservationId}/bill`);
    assert.equal(billAll.statusCode, 200, billAll.body);
    const { totals, lines } = billAll.json();

    assert.equal(totals.all.charges_idr, totals.A.charges_idr + totals.B.charges_idr + totals.C.charges_idr);
    assert.equal(totals.all.payments_idr, totals.A.payments_idr + totals.B.payments_idr + totals.C.payments_idr);
    assert.equal(totals.all.balance_idr, totals.all.charges_idr - totals.all.payments_idr);
    assert.equal(totals.all.balance_idr, totals.A.balance_idr + totals.B.balance_idr + totals.C.balance_idr);

    const partA = lines.filter((l: { part: string }) => l.part === 'A');
    const partB = lines.filter((l: { part: string }) => l.part === 'B');
    assert.ok(partA.some((l: { category: string }) => l.category === 'accommodation'));
    assert.ok(partA.some((l: { line_type: string }) => l.line_type === 'payment'));
    assert.ok(partB.some((l: { category: string }) => l.category === 'extra'));
    assert.ok(partB.some((l: { category: string }) => l.category === 'spa'));
    assert.equal(partB.filter((l: { category: string }) => l.category === 'spa').length, 1);

    // C15: Move spa charge from B to C appends minus + plus lines while keeping whole balance identical.
    const spaLine = partB.find((l: { category: string }) => l.category === 'spa');
    const moved = await app.ask('reservations', 'POST', `/admin/bill-lines/${spaLine.id}/move`, { part: 'C' });
    assert.equal(moved.statusCode, 201, moved.body);
    // The charge, its service charge and its tax each get a minus line and a plus line.
    assert.equal((moved.json().line_ids as number[]).length, 6);
    const afterMove = await app.ask('owner', 'GET', `/admin/bookings/${bk.reservationId}/bill`);
    assert.equal(afterMove.json().totals.all.balance_idr, totals.all.balance_idr);
    // 10 percent service charge and 10 percent tax on top of the spa charge move too.
    assert.equal(afterMove.json().totals.C.charges_idr, (spaLine.amount_idr * 121) / 100);
    assert.equal(afterMove.json().totals.B.charges_idr, totals.B.charges_idr - afterMove.json().totals.C.charges_idr);

    // Cross-tenant protection: hotel-b cannot access hotel-a's bill.
    const crossTenant = await app.ask('owner', 'GET', `/admin/bookings/${bk.reservationId}/bill`, undefined, 'hotel-b');
    assert.equal(crossTenant.statusCode, 401);
  });

  test('T-74 T-76 T-95 T-96 balance link lasts 24h, reuses when >5m left, supersedes on new charge, settles with M03 and return URL', async () => {
    const bk = await createConfirmedBooking({
      checkIn: '2027-04-01',
      checkOut: '2027-04-03',
      email: 't74@example.test',
      fullName: 'Ana Wijaya',
    });

    const statusBefore = await app.ask(null, 'GET', `/public/bookings/${bk.token}`);
    assert.equal(statusBefore.statusCode, 200);
    const initialBalance = statusBefore.json().next_part_amount_idr as number;
    assert.equal(statusBefore.json().can_pay_balance, true);
    assert.ok(initialBalance > 0);

    // T-74 + T-96: First Pay press creates 24-hour balance link with return URL pointing to booking page.
    const pay1 = await app.ask(null, 'POST', `/public/bookings/${bk.token}/pay`, { pay_all: false }, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(pay1.statusCode, 200, pay1.body);
    const url1 = pay1.json().payment_url as string;
    const exp1 = new Date(pay1.json().expires_at as string);
    assert.equal(exp1.getTime() - clock.getTime(), 24 * 60 * 60 * 1000);
    assert.ok(lastReturnUrl.includes(`/booking/result?token=${encodeURIComponent(bk.token)}&returned=1`));

    // T-95 (4.3.10): 1 hour later (23h left), pressing Pay again opens the exact same link without creating a new one!
    clock = new Date(clock.getTime() + 60 * 60 * 1000);
    const payReuse = await app.ask(null, 'POST', `/public/bookings/${bk.token}/pay`, { pay_all: false }, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(payReuse.statusCode, 200);
    assert.equal(payReuse.json().payment_url, url1);

    // T-95 (4.3.11): Staff adds a charge -> old link is superseded and next Pay press creates a new link for the new amount.
    const extraCharge = await app.ask(
      'owner',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { category: 'laundry', amount_idr: 100_000, quantity: 1, note: 'Express laundry', part: 'B' },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(extraCharge.statusCode, 201, extraCharge.body);

    const [oldLinkRow] = await app.sql('SELECT status FROM payments WHERE checkout_url = $1', [url1]);
    assert.equal(oldLinkRow.status, 'superseded');

    const pay2 = await app.ask(null, 'POST', `/public/bookings/${bk.token}/pay`, { pay_all: false }, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(pay2.statusCode, 200, pay2.body);
    const url2 = pay2.json().payment_url as string;
    assert.notEqual(url2, url1);

    // T-74: Advance 25 hours -> link 2 is now expired (not returned as active open link), pressing Pay creates link 3.
    clock = new Date(clock.getTime() + 25 * 60 * 60 * 1000);
    const statusAfter25h = await app.ask(null, 'GET', `/public/bookings/${bk.token}`);
    assert.equal(statusAfter25h.json().latest_payment_url, null);

    const pay3 = await app.ask(null, 'POST', `/public/bookings/${bk.token}/pay`, { pay_all: false }, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(pay3.statusCode, 200, pay3.body);
    assert.notEqual(pay3.json().payment_url, url2);

    const [latestLink] = await app.sql('SELECT invoice_number, amount_idr FROM payments WHERE checkout_url = $1', [
      pay3.json().payment_url,
    ]);
    assert.equal(Number(latestLink.amount_idr), initialBalance + 121_000);

    // T-76 (4.3.4): Gateway settles the balance -> part paid, bill line, receipt number, and M03 queued + sent!
    const sentBefore = app.sent.length;
    const settled = await sendWebhookPaid(latestLink.invoice_number as string, Number(latestLink.amount_idr));
    assert.equal(settled.statusCode, 200);

    const statusAfterPay = await app.ask(null, 'GET', `/public/bookings/${bk.token}`);
    assert.equal(statusAfterPay.json().due_idr, 0);
    assert.equal(statusAfterPay.json().payment_status, 'paid_in_full');
    assert.equal(statusAfterPay.json().receipts.length, 2);

    const m03Logs = await app.sql(
      "SELECT status, template_key FROM message_logs WHERE reservation_id = $1 AND template_key = 'M03'",
      [bk.reservationId],
    );
    assert.equal(m03Logs.length, 1);
    assert.equal(m03Logs[0].status, 'sent');
    const m03Email = app.sent.slice(sentBefore).find((m) => m.to === 't74@example.test');
    assert.ok(m03Email);
    assert.ok(m03Email.text.includes(statusAfterPay.json().receipts[1].receipt_number));
    assert.ok(m03Email.text.includes(`/booking/result?token=${encodeURIComponent(bk.token)}`));
  });

  test('T-75 booking with 2 open parts lets guest pay all open parts with 1 payment link', async () => {
    const bk = await createConfirmedBooking({
      checkIn: '2027-04-10',
      checkOut: '2027-04-12',
      email: 't75@example.test',
      fullName: 'Budi Santoso',
    });

    // Split the remaining balance into 2 open parts (sequence 2 and sequence 3).
    const [part2] = await app.sql(
      "SELECT id, amount_idr, due_date FROM payment_schedules WHERE reservation_id = $1 AND status = 'pending' ORDER BY sequence ASC LIMIT 1",
      [bk.reservationId],
    );
    const half = Math.floor(Number(part2.amount_idr) / 2);
    const rest = Number(part2.amount_idr) - half;
    await app.sql('UPDATE payment_schedules SET amount_idr = $1, label = $2 WHERE id = $3', [
      half,
      'Installment 1',
      part2.id,
    ]);
    await app.sql(
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date, status)
       VALUES ($1, $2, 3, 'Final balance', $3, $4, 'pending')`,
      [app.a.accountId, bk.reservationId, rest, part2.due_date],
    );

    const view = await app.ask(null, 'GET', `/public/bookings/${bk.token}`);
    assert.equal(view.statusCode, 200);
    assert.equal(view.json().can_pay_all, true);
    assert.equal(view.json().open_parts_count, 2);
    assert.equal(view.json().all_open_amount_idr, half + rest);

    const payAll = await app.ask(null, 'POST', `/public/bookings/${bk.token}/pay`, { pay_all: true }, 'hotel-a', {
      'idempotency-key': randomUUID(),
    });
    assert.equal(payAll.statusCode, 200, payAll.body);
    const [payRow] = await app.sql(
      'SELECT invoice_number, amount_idr, covered_schedule_ids FROM payments WHERE checkout_url = $1',
      [payAll.json().payment_url],
    );
    assert.equal(Number(payRow.amount_idr), half + rest);
    assert.equal((payRow.covered_schedule_ids as string[]).length, 2);

    const settled = await sendWebhookPaid(payRow.invoice_number as string, half + rest);
    assert.equal(settled.statusCode, 200);

    const pendingAfter = await app.sql(
      "SELECT id FROM payment_schedules WHERE reservation_id = $1 AND status = 'pending'",
      [bk.reservationId],
    );
    assert.equal(pendingAfter.length, 0);
  });

  test('T-97 duplicate payment on paid part and payment on cancelled booking create 2 payments, 2 pending refunds, 2 alerts and no 2nd receipt', async () => {
    // 1) Paid part with a second open link (simulates race where an older/second link is paid after part already settled).
    const bkPaid = await createConfirmedBooking({
      checkIn: '2027-04-20',
      checkOut: '2027-04-22',
      email: 't97a@example.test',
      fullName: 'Siti Rahma',
    });
    const [paidSched] = await app.sql(
      "SELECT id, amount_idr FROM payment_schedules WHERE reservation_id = $1 AND status = 'paid' LIMIT 1",
      [bkPaid.reservationId],
    );
    const dupInvoice = `${bkPaid.reference}-P1-R2`;
    await app.sql(
      `INSERT INTO payments (account_id, reservation_id, payment_schedule_id, covered_schedule_ids, invoice_number, provider, amount_idr, status, checkout_url, expires_at)
       VALUES ($1, $2, $3, ARRAY[$3::BIGINT], $4, 'xendit', $5, 'pending', 'https://checkout.xendit.example/dup', NOW() + INTERVAL '24 hours')`,
      [app.a.accountId, bkPaid.reservationId, paidSched.id, dupInvoice, Number(paidSched.amount_idr)],
    );

    // 2) Cancelled booking with an open balance link.
    const bkCancelled = await createConfirmedBooking({
      checkIn: '2027-04-25',
      checkOut: '2027-04-27',
      email: 't97b@example.test',
      fullName: 'Rudi Hartono',
    });
    const payCancelLink = await app.ask(
      null,
      'POST',
      `/public/bookings/${bkCancelled.token}/pay`,
      { pay_all: false },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(payCancelLink.statusCode, 200);
    const [cancelPayRow] = await app.sql('SELECT invoice_number, amount_idr FROM payments WHERE checkout_url = $1', [
      payCancelLink.json().payment_url,
    ]);
    await app.sql("UPDATE reservations SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1", [
      bkCancelled.reservationId,
    ]);

    // Gateway reports BOTH payments.
    const w1 = await sendWebhookPaid(dupInvoice, Number(paidSched.amount_idr));
    assert.equal(w1.statusCode, 200);
    const w2 = await sendWebhookPaid(cancelPayRow.invoice_number as string, Number(cancelPayRow.amount_idr));
    assert.equal(w2.statusCode, 200);

    // Verify: 2 paid payment records, 2 pending refunds, 2 staff alerts, NO second receipt on paid part!
    const paidDupRows = await app.sql('SELECT status FROM payments WHERE invoice_number IN ($1, $2)', [
      dupInvoice,
      cancelPayRow.invoice_number,
    ]);
    assert.equal(paidDupRows.length, 2);
    assert.ok(paidDupRows.every((r) => r.status === 'paid'));

    const refundRows = await app.sql(
      "SELECT reservation_id, status, calculated_refundable_idr FROM refunds WHERE reservation_id IN ($1, $2) AND status = 'pending'",
      [bkPaid.reservationId, bkCancelled.reservationId],
    );
    assert.equal(refundRows.length, 2);

    const alertRows = await app.sql(
      `SELECT alert_type FROM staff_alerts WHERE reservation_id IN ($1, $2)
       AND alert_type IN ('duplicate_payment_on_paid_part', 'payment_on_cancelled_booking')`,
      [bkPaid.reservationId, bkCancelled.reservationId],
    );
    assert.equal(alertRows.length, 2);

    // Still only 1 receipt on bkPaid (no second receipt for the same part!).
    const receiptsPaidPart = await app.sql(
      "SELECT receipt_number FROM folio_lines WHERE reservation_id = $1 AND line_type = 'payment' AND receipt_number IS NOT NULL",
      [bkPaid.reservationId],
    );
    assert.equal(receiptsPaidPart.length, 1);
  });

  test('T-78 T-98 downloads EN & ID PDF receipts, blocks cross-booking access, shows sent refunds, and degrades cleanly when PDF fails', async () => {
    const enBooking = await createConfirmedBooking({
      checkIn: '2027-05-01',
      checkOut: '2027-05-03',
      email: 't78-en@example.test',
      fullName: 'Claire Martin',
      locale: 'en',
    });
    const idBooking = await createConfirmedBooking({
      checkIn: '2027-05-05',
      checkOut: '2027-05-07',
      email: 't98-id@example.test',
      fullName: 'Putu Mahendra',
      locale: 'id',
    });

    // Record a processed refund with bank reference on the Indonesian booking (4.4.7, T-98).
    await app.sql(
      `INSERT INTO refunds (account_id, reservation_id, calculated_refundable_idr, approved_amount_idr, status, reason, reference_note, processed_at)
       VALUES ($1, $2, 200000, 200000, 'processed', 'Goodwill adjustment', 'BCA-TRF-20270501', NOW())`,
      [app.a.accountId, idBooking.reservationId],
    );

    // T-78: English receipt PDF contains all required fields.
    const enView = await app.ask(null, 'GET', `/public/bookings/${enBooking.token}`);
    const enReceiptNum = enView.json().receipts[0].receipt_number as string;
    const enPdf = await app.ask(null, 'GET', `/public/bookings/${enBooking.token}/receipts/${enReceiptNum}`);
    assert.equal(enPdf.statusCode, 200);
    assert.equal(enPdf.headers['content-type'], 'application/pdf');
    const enPdfText = enPdf.rawPayload.toString('utf8');
    assert.ok(enPdfText.startsWith('%PDF-1.4'));
    for (const piece of [
      'PAYMENT RECEIPT',
      'Sawah Villas Ubud',
      'PT Sawah Hospitality',
      'Jl. Raya Ubud 12',
      enReceiptNum,
      'Claire Martin',
      enBooking.reference,
      '2027-05-01 to 2027-05-03',
    ]) {
      assert.ok(enPdfText.includes(piece), `Expected ${piece} in EN receipt PDF`);
    }

    // T-78 (4.4.5): Asking for enBooking's receipt with idBooking's link fails with 404 NOT_FOUND.
    const wrongBookingReq = await app.ask(null, 'GET', `/public/bookings/${idBooking.token}/receipts/${enReceiptNum}`);
    assert.equal(wrongBookingReq.statusCode, 404);
    assert.equal(wrongBookingReq.json().code, 'NOT_FOUND');

    // T-98 (4.4.6, 4.4.7): Indonesian booking shows processed refund row with bank reference AND Indonesian PDF.
    const idView = await app.ask(null, 'GET', `/public/bookings/${idBooking.token}`);
    assert.equal(idView.statusCode, 200);
    assert.equal(idView.json().booking_language, 'id');
    assert.equal(idView.json().refunds.length, 1);
    assert.equal(idView.json().refunds[0].reference_note, 'BCA-TRF-20270501');
    assert.equal(idView.json().refunds[0].amount_idr, 200_000);

    const idReceiptNum = idView.json().receipts[0].receipt_number as string;
    const idPdf = await app.ask(null, 'GET', `/public/bookings/${idBooking.token}/receipts/${idReceiptNum}`);
    assert.equal(idPdf.statusCode, 200);
    const idPdfText = idPdf.rawPayload.toString('utf8');
    assert.ok(idPdfText.includes('KWITANSI PEMBAYARAN'));
    assert.ok(idPdfText.includes('Putu Mahendra'));

    // T-98 (4.4.8): Simulate file service down -> 503 FILE_NOT_READY, and payment row stays visible in A06!
    failPdfRender = true;
    try {
      const failedPdf = await app.ask(null, 'GET', `/public/bookings/${idBooking.token}/receipts/${idReceiptNum}`);
      assert.equal(failedPdf.statusCode, 503);
      assert.equal(failedPdf.json().code, 'FILE_NOT_READY');

      const stillThere = await app.ask(null, 'GET', `/public/bookings/${idBooking.token}`);
      assert.equal(stillThere.statusCode, 200);
      assert.equal(stillThere.json().receipts.length, 1);
      assert.equal(stillThere.json().receipts[0].receipt_number, idReceiptNum);
    } finally {
      failPdfRender = false;
    }
  });

  test('11.1.5 4.2.7 a moved line cannot move again, and the guest sees 1 charge', async () => {
    // Earlier tests move the clock forward. Go back, so the staff sessions are valid.
    // 15:55 UTC is 23:55 in Bali, so the move below happens on the next hotel day.
    clock = new Date('2027-02-01T15:55:00Z');
    const bk = await createConfirmedBooking({
      checkIn: '2027-07-05',
      checkOut: '2027-07-07',
      email: 'moveonce@example.test',
      fullName: 'Komang Ayu',
    });
    const added = await app.ask(
      'owner',
      'POST',
      `/admin/bookings/${bk.reservationId}/bill/charges`,
      { category: 'spa', amount_idr: 250_000, quantity: 1, note: 'Massage', part: 'B' },
      'hotel-a',
      { 'idempotency-key': randomUUID() },
    );
    assert.equal(added.statusCode, 201, added.body);
    const lineId = (added.json().line_ids as number[])[0];
    const addedOn = '2027-02-01';
    clock = new Date('2027-02-01T16:05:00Z');
    const first = await app.ask('owner', 'POST', `/admin/bill-lines/${lineId}/move`, { part: 'C' });
    assert.equal(first.statusCode, 201, first.body);
    const second = await app.ask('owner', 'POST', `/admin/bill-lines/${lineId}/move`, { part: 'C' });
    assert.equal(second.statusCode, 409, second.body);
    // The moved charge can go back, and its tax goes back with it.
    const movedCharge = (first.json().line_ids as number[])[(first.json().line_ids as number[]).length / 2];
    const back = await app.ask('owner', 'POST', `/admin/bill-lines/${movedCharge}/move`, { part: 'B' });
    assert.equal(back.statusCode, 201, back.body);
    assert.equal((back.json().line_ids as number[]).length, (first.json().line_ids as number[]).length);
    const readBill = async () => (await app.ask('owner', 'GET', `/admin/bookings/${bk.reservationId}/bill`)).json();
    assert.equal((await readBill()).totals.C.balance_idr, 0);

    // Staff move only the tax away and back. The next move of the charge still takes the tax along.
    const move = async (id: number | undefined, part: string) => {
      const res = await app.ask('owner', 'POST', `/admin/bill-lines/${id}/move`, { part });
      assert.equal(res.statusCode, 201, res.body);
      return res.json().line_ids as number[];
    };
    const ids = back.json().line_ids as number[];
    const chargeNow = ids[ids.length / 2];
    const taxNow = ids.at(-1);
    const taxAway = await move(taxNow, 'C');
    await move(taxAway.at(-1), 'B');
    const inA = await move(chargeNow, 'A');
    const after = await readBill();
    assert.equal(after.totals.B.balance_idr, 0);
    assert.equal(after.totals.C.balance_idr, 0);

    const page = await app.ask(null, 'GET', `/public/bookings/${bk.token}`);
    const spa = (page.json().added_charges as { category: string; amount_idr: number; date: string }[]).filter(
      (line) => line.category === 'spa',
    );
    assert.deepEqual(
      spa.map((line) => [line.date, line.amount_idr]),
      [[addedOn, 250_000]],
    );

    // Reversing the charge also reverses its service charge and tax, also when the tax is in another part.
    const chargeInA = inA[inA.length / 2];
    const taxInA = inA.at(-1);
    await move(taxInA, 'C');
    const reversal = await app.ask('owner', 'POST', `/admin/bill-lines/${chargeInA}/reverse`, {
      reason: 'Wrong room',
    });
    assert.equal(reversal.statusCode, 201, reversal.body);
    const reversed = await readBill();
    assert.equal(reversed.totals.C.balance_idr, 0);
    assert.equal(reversed.totals.all.charges_idr, after.totals.all.charges_idr - 302_500);
  });

  test('4.5.5 a refund cannot be more than the guest paid', async () => {
    const bk = await createConfirmedBooking({
      checkIn: '2027-07-10',
      checkOut: '2027-07-12',
      email: 'refundcap@example.test',
      fullName: 'Nyoman Adi',
    });
    const cancel = await app.ask('owner', 'POST', `/admin/bookings/${bk.reservationId}/cancel`, {
      reason: 'Guest asked',
    });
    assert.equal(cancel.statusCode, 200, cancel.body);
    const url = `/admin/refunds/${cancel.json().refund_id}/process`;
    const tooMuch = await app.ask('owner', 'POST', url, {
      approved_amount_idr: bk.depositIdr + 1,
      reference_note: 'BCA 1',
    });
    assert.equal(tooMuch.statusCode, 400, tooMuch.body);
    const exact = await app.ask('owner', 'POST', url, {
      approved_amount_idr: bk.depositIdr,
      reference_note: 'BCA 1',
    });
    assert.equal(exact.statusCode, 200, exact.body);
  });

  test('3.5.17 11.1.4 pay at hotel sends a confirmation, and opening the bill many times writes it once', async () => {
    const policy = await app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'PAYHOTEL',
      name: 'Pay at hotel',
      preset: 'flexible',
      windows: [{ days_before: 1, refund_percent: 100 }],
      deposit_percent: 0,
      balance_due_days: 0,
      description: 'Pay at the hotel.',
    });
    assert.equal(policy.statusCode, 201, policy.body);
    const rooms = await app.sql('SELECT id FROM units WHERE account_id = $1 ORDER BY id', [app.a.accountId]);
    const plan = await app.ask('owner', 'POST', '/admin/rate-plans', {
      property_id: hotel,
      policy_id: policy.json().id,
      code: 'PAYHOTEL',
      name: 'Pay at hotel rate',
      derivation_type: 'none',
      derivation_value: 0,
      meals_included: 'breakfast',
      room_ids: rooms.map((room) => Number(room.id)),
    });
    assert.equal(plan.statusCode, 201, plan.body);

    const quote = {
      check_in: '2027-07-15',
      check_out: '2027-07-17',
      adults: 2,
      child_ages: [],
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: plan.json().id }],
      extras: [],
      pay_full: false,
      locale: 'en',
    };
    const priced = await app.ask(null, 'POST', '/public/quote', quote);
    const request = {
      ...quote,
      display_currency: 'IDR',
      full_name: 'Wayan Sari',
      email: 'payhotel@example.test',
      phone: '+6281234567890',
      accept_terms: true,
      whatsapp_opt_in: true,
      expected_total_idr: priced.json().total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    };
    const headers = { 'idempotency-key': randomUUID(), 'x-forwarded-for': nextIp() };
    const before = app.sent.length;
    const booked = await app.ask(null, 'POST', '/public/bookings', request, 'hotel-a', headers);
    assert.equal(booked.statusCode, 201, booked.body);
    assert.equal(booked.json().status, 'confirmed');

    const mail = app.sent.slice(before);
    assert.equal(mail.filter((m) => m.to === 'payhotel@example.test').length, 1);
    const page = await app.ask(null, 'GET', `/public/bookings/${booked.json().booking_token}`);
    assert.equal(page.json().can_pay_balance, true);
    // Without a payment gateway, the page shows no Pay button.
    await app.sql('UPDATE accounts SET payment_provider = NULL WHERE id = $1', [app.a.accountId]);
    const offline = await app.ask(null, 'GET', `/public/bookings/${booked.json().booking_token}`);
    assert.equal(offline.json().can_pay_balance, false);
    await app.sql("UPDATE accounts SET payment_provider = 'xendit' WHERE id = $1", [app.a.accountId]);
    assert.ok(mail.some((m) => m.subject === `New booking ${booked.json().reference}`));

    // A repeat of the same request sends nothing more (3.4.21).
    const again = await app.ask(null, 'POST', '/public/bookings', request, 'hotel-a', headers);
    assert.equal(again.statusCode, 201, again.body);
    assert.equal(app.sent.length, before + mail.length);

    const [resv] = await app.sql('SELECT id FROM reservations WHERE reference = $1', [booked.json().reference]);
    await Promise.all(Array.from({ length: 8 }, () => app.ask('owner', 'GET', `/admin/bookings/${resv.id}/bill`)));
    const [rooms1] = await app.sql(
      "SELECT count(*)::int AS n FROM folio_lines WHERE reservation_id = $1 AND category = 'accommodation'",
      [resv.id],
    );
    assert.equal(rooms1.n, 1);
  });
});
