// End-to-end tests for Build 11: guest booking page, private link security, cancel/change requests,
// staff cancellation/refunds, guest sign-in rate limits and cross-site protection (T-69 to T-73, T-79 to T-84, T-89 to T-94, T-99, T-100, T-103).
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { after, before, beforeEach, describe, test } from 'node:test';
import { createBookingLinkToken, deriveLinkSigningKey, hashLinkSecret } from '@rezervate/db';
import { messages } from '@rezervate/i18n';
import { DEV_TURNSTILE_TOKEN } from '@rezervate/integrations';
import { startTestServer } from '../testing.ts';

const TEST_LINK_SIGNING_KEY = 'build-11-test-link-signing-key-2027';

describe('Build 11 guest booking page and cancellation (4.1, 4.2, 4.5, 4.6, 4.11)', () => {
  let clock = new Date('2027-02-20T02:00:00Z'); // 2027-02-20 10:00 Asia/Makassar
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let logBuffer = '';
  let unitIds: number[] = [];
  let unitTypeId = 0;
  let ratePlanId = 0;
  let policyId = 0;
  let promoId = 0;

  before(async () => {
    const logStream = new Writable({
      write(chunk, _enc, cb) {
        logBuffer += chunk.toString();
        cb();
      },
    });
    app = await startTestServer(() => clock, {
      linkSigningKey: TEST_LINK_SIGNING_KEY,
      logger: { stream: logStream },
    });

    await app.sql("UPDATE accounts SET timezone = 'Asia/Makassar', reference_prefix = 'EXV' WHERE id = $1", [
      app.a.accountId,
    ]);
    await app.sql(
      "UPDATE properties SET onboarding_completed_at = NOW(), whatsapp_e164 = '+628111222333', email = 'desk@example.test' WHERE id = $1",
      [app.a.propertyId],
    );

    const [pol] = await app.sql(
      `INSERT INTO policies (account_id, property_id, code, name, preset, windows, refund_basis, deposit_percent, balance_due_days, description)
       VALUES ($1, $2, 'EX14', 'Flexible 14d', 'custom',
               '[{"days_before":14,"refund_percent":100},{"days_before":7,"refund_percent":50}]'::jsonb,
               'percent_of_paid', 30, 14, 'Full refund 14 days before arrival, 50% 7 days before.')
       RETURNING id`,
      [app.a.accountId, app.a.propertyId],
    );
    policyId = Number(pol.id);

    const [ut] = await app.sql(
      `INSERT INTO unit_types (account_id, property_id, code, name, inventory_mode, bedrooms, bathrooms, guests_included, max_guests, base_rate_idr)
       VALUES ($1, $2, 'GARDEN', 'Garden Villa', 'pooled', 1, 1, 2, 4, 1500000) RETURNING id`,
      [app.a.accountId, app.a.propertyId],
    );
    unitTypeId = Number(ut.id);

    const u1 = await app.sql(
      `INSERT INTO units (account_id, property_id, unit_type_id, code, name, is_active, bookable_online)
       VALUES ($1, $2, $3, 'GV1', 'Garden Villa 1', true, true) RETURNING id`,
      [app.a.accountId, app.a.propertyId, unitTypeId],
    );
    const u2 = await app.sql(
      `INSERT INTO units (account_id, property_id, unit_type_id, code, name, is_active, bookable_online)
       VALUES ($1, $2, $3, 'GV2', 'Garden Villa 2', true, true) RETURNING id`,
      [app.a.accountId, app.a.propertyId, unitTypeId],
    );
    unitIds = [Number(u1[0].id), Number(u2[0].id)];

    const [rp] = await app.sql(
      `INSERT INTO rate_plans (account_id, property_id, policy_id, code, name, derivation_type, derivation_value, meals_included)
       VALUES ($1, $2, $3, 'STD', 'Standard Rate', 'none', 0, 'breakfast') RETURNING id`,
      [app.a.accountId, app.a.propertyId, policyId],
    );
    ratePlanId = Number(rp.id);
    for (const uid of unitIds) {
      await app.sql(
        `INSERT INTO unit_rate_plans (account_id, property_id, rate_plan_id, unit_id) VALUES ($1, $2, $3, $4)`,
        [app.a.accountId, app.a.propertyId, ratePlanId, uid],
      );
    }

    const [promo] = await app.sql('SELECT id FROM promo_codes LIMIT 1');
    promoId = Number(promo.id);
  });

  after(() => app.stop());

  async function setClock(iso: string) {
    clock = new Date(iso);
    const expires = new Date(clock.getTime() + 7 * 86_400_000);
    await app.sql('UPDATE user_sessions SET last_active_at = $1, expires_at = $2', [clock, expires]);
  }

  beforeEach(async () => {
    const rlKeys = await app.redis.keys('rl:*');
    if (rlKeys.length > 0) await app.redis.del(...rlKeys);
  });

  async function seedBooking(opts: {
    reference: string;
    status: string;
    checkIn?: string;
    checkOut?: string;
    totalIdr?: number;
    paidIdr?: number;
    locale?: 'en' | 'id';
    email?: string;
    roomsCount?: number;
    refundBasis?: 'percent_of_paid' | 'percent_of_total';
    promoCodeId?: number | null;
    holdExpiresAt?: Date | null;
  }) {
    const checkIn = opts.checkIn ?? '2027-03-12';
    const checkOut = opts.checkOut ?? '2027-03-14';
    const totalIdr = opts.totalIdr ?? 3_363_800;
    const paidIdr = opts.paidIdr ?? 1_009_140;
    const locale = opts.locale ?? 'en';
    const email = opts.email ?? `guest-${opts.reference.toLowerCase()}@example.test`;
    const roomsCount = opts.roomsCount ?? 1;
    const signingKey = deriveLinkSigningKey(app.keys, TEST_LINK_SIGNING_KEY);
    const { token, hash } = createBookingLinkToken(signingKey, app.a.accountId, opts.reference, 1);

    const [guest] = await app.sql(
      `INSERT INTO guests (account_id, full_name, email, whatsapp_e164, preferred_locale)
       VALUES ($1, 'Ana Wijaya', $2, '+6281234567890', $3) RETURNING id`,
      [app.a.accountId, email, locale],
    );
    const guestId = Number(guest.id);

    const policySnapshot = {
      policy_id: policyId,
      name: 'Flexible 14d',
      description: 'Full refund until 26 Feb, 50% until 5 Mar.',
      refund_basis: opts.refundBasis ?? 'percent_of_paid',
      deposit_percent: 30,
      balance_due_days: 14,
      windows: [
        { days_before: 14, refund_percent: 100 },
        { days_before: 7, refund_percent: 50 },
      ],
      schedule: [
        { from: null, until: '2027-02-26', refund_percent: 100 },
        { from: '2027-02-27', until: '2027-03-05', refund_percent: 50 },
        { from: '2027-03-06', until: null, refund_percent: 0 },
      ],
    };

    const priceSnapshot = {
      rooms: Array.from({ length: roomsCount }, (_, idx) => ({
        room_name: `Garden Villa Room ${idx + 1}`,
        rate_name: 'Saved Standard Rate',
      })),
    };

    const [resv] = await app.sql(
      `INSERT INTO reservations (
         account_id, property_id, guest_id, promo_code_id, reference, status, payment_status,
         hold_kind, hold_expires_at, total_idr, amount_due_now_idr,
         price_snapshot, policy_snapshot, stay_portal_token_hash, link_version, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, 1, $15, $15)
       RETURNING id`,
      [
        app.a.accountId,
        app.a.propertyId,
        guestId,
        opts.promoCodeId ?? null,
        opts.reference,
        opts.status,
        paidIdr >= totalIdr ? 'paid_in_full' : paidIdr > 0 ? 'deposit_paid' : 'unpaid',
        opts.status === 'hold' ? 'web' : null,
        opts.holdExpiresAt ?? null,
        totalIdr,
        totalIdr - paidIdr,
        JSON.stringify(priceSnapshot),
        JSON.stringify(policySnapshot),
        hash,
        clock,
      ],
    );
    const reservationId = Number(resv.id);

    const itemIds: number[] = [];
    for (let i = 0; i < roomsCount; i++) {
      const uid = unitIds[i % unitIds.length] as number;
      const [item] = await app.sql(
        `INSERT INTO reservation_items (
           account_id, reservation_id, unit_id, unit_type_id, rate_plan_id,
           check_in, check_out, nights, adults, children, accommodation_idr
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 2, 2, $8, $9) RETURNING id`,
        [
          app.a.accountId,
          reservationId,
          uid,
          unitTypeId,
          ratePlanId,
          checkIn,
          checkOut,
          i,
          Math.trunc(totalIdr / roomsCount),
        ],
      );
      itemIds.push(Number(item.id));
    }

    await app.sql(
      `INSERT INTO payment_schedules (account_id, reservation_id, sequence, label, amount_idr, due_date, status)
       VALUES ($1, $2, 1, 'Deposit', $3, '2027-02-01', $4),
              ($1, $2, 2, 'Balance', $5, '2027-02-26', 'pending')`,
      [app.a.accountId, reservationId, paidIdr, paidIdr > 0 ? 'paid' : 'pending', Math.max(0, totalIdr - paidIdr)],
    );

    if (paidIdr > 0) {
      await app.sql(
        `INSERT INTO folio_lines (account_id, reservation_id, folio_window, business_date, line_type, category, description, amount_idr)
         VALUES ($1, $2, 'A', '2027-02-01', 'charge', 'accommodation', 'Stay charges', $3)`,
        [app.a.accountId, reservationId, totalIdr],
      );
      await app.sql(
        `INSERT INTO folio_lines (account_id, reservation_id, folio_window, business_date, line_type, category, description, amount_idr, method, receipt_number)
         VALUES ($1, $2, 'A', '2027-02-01', 'payment', 'online_payment', 'Online deposit', $3, 'xendit', $4)`,
        [app.a.accountId, reservationId, -paidIdr, `EXV-RCP-${opts.reference}`],
      );
    }

    return { reservationId, guestId, token, itemIds, email };
  }

  test('T-69 creates HMAC-SHA256 private link and stores ONLY its SHA-256 hash in the database', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const quoteRes = await app.ask(null, 'POST', '/public/quote', {
      check_in: '2027-05-01',
      check_out: '2027-05-03',
      adults: 2,
      rooms: [{ offer_id: `type:${unitTypeId}`, rate_plan_id: ratePlanId }],
      extras: [],
      pay_full: false,
    });
    assert.equal(quoteRes.statusCode, 200);
    const quote = quoteRes.json();

    const createRes = await app.ask(
      null,
      'POST',
      '/public/bookings',
      {
        check_in: '2027-05-01',
        check_out: '2027-05-03',
        adults: 2,
        rooms: [{ offer_id: `type:${unitTypeId}`, rate_plan_id: ratePlanId }],
        extras: [],
        pay_full: false,
        full_name: 'Made Guest',
        email: 'made-t69@example.test',
        phone: '+6281234567890',
        accept_terms: true,
        expected_total_idr: quote.total_idr,
        turnstile_token: DEV_TURNSTILE_TOKEN,
      },
      'hotel-a',
      { 'idempotency-key': 'idem-t69-1' },
    );
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json();
    assert.ok(created.booking_token);
    assert.ok(created.reference);

    // 4.1.2: exact deterministic HMAC-SHA256(LINK_SIGNING_KEY, accountId:reference:linkVersion).
    const expected = createBookingLinkToken(
      deriveLinkSigningKey(app.keys, TEST_LINK_SIGNING_KEY),
      app.a.accountId,
      created.reference,
      1,
    );
    assert.equal(created.booking_token, expected.token);

    // 4.1.1: opens without an account.
    const pageRes = await app.ask(null, 'GET', `/public/bookings/${created.booking_token}`);
    assert.equal(pageRes.statusCode, 200);
    assert.equal(pageRes.json().reference, created.reference);

    // 4.1.3: DB holds ONLY the SHA-256 hash and zero token columns.
    const cols = await app.sql(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'reservations' AND column_name = 'stay_portal_token_enc'",
    );
    assert.equal(cols.length, 0);

    const [row] = await app.sql('SELECT * FROM reservations WHERE reference = $1', [created.reference]);
    assert.equal(row.stay_portal_token_hash, hashLinkSecret(created.booking_token));
    assert.equal(JSON.stringify(row).includes(created.booking_token), false);
  });

  test('T-70 invalidates earlier links immediately on link rotation and expires links 91 days after departure', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({
      reference: 'EXV-2027-00070',
      status: 'confirmed',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
    });

    assert.equal((await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).statusCode, 200);

    // 4.1.5: staff increases link_version -> earlier link stops immediately.
    const rotRes = await app.ask('owner', 'POST', `/admin/bookings/${seeded.reservationId}/rotate-link`);
    assert.equal(rotRes.statusCode, 200);
    const rotated = rotRes.json();
    assert.equal(rotated.link_version, 2);
    assert.notEqual(rotated.booking_token, seeded.token);

    const oldRes = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`);
    assert.equal(oldRes.statusCode, 404);
    assert.deepEqual(oldRes.json(), { code: 'LINK_INVALID' });

    // New token works on day 90 after departure (2027-03-14 + 90d = 2027-06-12).
    await setClock('2027-06-12T10:00:00Z');
    assert.equal((await app.ask(null, 'GET', `/public/bookings/${rotated.booking_token}`)).statusCode, 200);

    // 4.1.4: day 91 after departure (2027-06-13) stops working with no booking data.
    await setClock('2027-06-13T01:00:00Z'); // 09:00 Asia/Makassar on 2027-06-13
    const expiredRes = await app.ask(null, 'GET', `/public/bookings/${rotated.booking_token}`);
    assert.equal(expiredRes.statusCode, 404);
    assert.deepEqual(expiredRes.json(), { code: 'LINK_INVALID' });
  });

  test('T-71 and T-91 set noindex/no-referrer/no-store headers on booking page and receipts and never log tokens', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({ reference: 'EXV-2027-00071', status: 'confirmed' });
    logBuffer = '';

    const pageRes = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`);
    assert.equal(pageRes.statusCode, 200);
    assert.equal(pageRes.headers['x-robots-tag'], 'noindex, nofollow');
    assert.equal(pageRes.headers['referrer-policy'], 'no-referrer');
    assert.equal(pageRes.headers['cache-control'], 'no-store');

    const pdfRes = await app.ask(null, 'GET', `/public/bookings/${seeded.token}/receipts/EXV-RCP-EXV-2027-00071`);
    assert.equal(pdfRes.statusCode, 200);
    assert.equal(pdfRes.headers['content-type'], 'application/pdf');
    assert.equal(pdfRes.headers['x-robots-tag'], 'noindex, nofollow');
    assert.equal(pdfRes.headers['referrer-policy'], 'no-referrer');
    assert.ok(String(pdfRes.headers['cache-control']).includes('no-store'));

    // 4.1.8: raw booking token MUST NEVER appear in logs.
    assert.equal(logBuffer.includes(seeded.token), false);
    assert.ok(logBuffer.includes('[REDACTED]'));
  });

  test('T-72 shows saved prices and cancel rule even after hotel edits live rates and policies', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({
      reference: 'EXV-2027-00072',
      status: 'confirmed',
      totalIdr: 3_363_800,
      paidIdr: 1_009_140,
    });

    // Mutate live rate and live policy after booking was made.
    await app.sql("UPDATE rate_plans SET name = 'Renamed Live Rate' WHERE id = $1", [ratePlanId]);
    await app.sql("UPDATE policies SET name = 'Strict Live Policy', windows = '[]'::jsonb WHERE id = $1", [policyId]);

    const res = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`);
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.total_idr, 3_363_800);
    assert.equal(body.paid_idr, 1_009_140);
    assert.equal(body.due_idr, 2_354_660);
    assert.equal(body.rooms[0].rate_name, 'Saved Standard Rate');
    assert.equal(body.cancel_rule.name, 'Flexible 14d');
    assert.equal(body.cancel_rule.windows.length, 2);
  });

  test('T-73 returns exact actions per status for all 8 statuses and preserves booking language', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const expectedActions: Record<string, string[]> = {
      hold: ['pay', 'cancel', 'whatsapp'],
      confirmed: ['pay_balance', 'receipts', 'online_check_in', 'ask_cancel_or_change'],
      paid_needs_rebooking: ['receipts', 'whatsapp'],
      checked_in: ['pay_balance', 'receipts', 'whatsapp'],
      checked_out: ['receipts', 'book_again'],
      cancelled: ['receipts', 'book_again'],
      expired: ['book_again'],
      no_show: ['receipts', 'whatsapp'],
    };

    let idx = 1;
    for (const [status, actions] of Object.entries(expectedActions)) {
      const seeded = await seedBooking({
        reference: `EXV-2027-7300${idx++}`,
        status,
        locale: 'id',
        holdExpiresAt: status === 'hold' ? new Date(clock.getTime() + 30 * 60_000) : null,
      });
      const res = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`);
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.status, status);
      assert.equal(body.booking_language, 'id');
      assert.deepEqual(body.actions, actions);
    }
  });

  test('T-79, T-80 and T-99 calculate exact hotel-time refund amounts and clamp percent_of_total to paid amount', async () => {
    const seeded = await seedBooking({
      reference: 'EXV-2027-00079',
      status: 'confirmed',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      totalIdr: 3_363_800,
      paidIdr: 1_009_140,
    });

    // T-99: 26 Feb 23:59 hotel time (Asia/Makassar UTC+8 = 15:59Z) -> 14 days, 100%, 1,009,140.
    await setClock('2027-02-26T15:59:00Z');
    const r1 = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}/cancel-preview`)).json();
    assert.equal(r1.days_left, 14);
    assert.equal(r1.percent, 100);
    assert.equal(r1.refund_idr, 1_009_140);

    // T-99: 27 Feb 00:01 hotel time (16:01Z) -> 13 days, 50%, 504,570.
    await setClock('2027-02-26T16:01:00Z');
    const r2 = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}/cancel-preview`)).json();
    assert.equal(r2.days_left, 13);
    assert.equal(r2.percent, 50);
    assert.equal(r2.refund_idr, 504_570);

    // T-79: 1 March -> 504,570.
    await setClock('2027-03-01T02:00:00Z');
    const r3 = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}/cancel-preview`)).json();
    assert.equal(r3.refund_idr, 504_570);

    // T-80: 6 March -> 0 (no rule window fits).
    await setClock('2027-03-06T02:00:00Z');
    const r4 = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}/cancel-preview`)).json();
    assert.equal(r4.percent, 0);
    assert.equal(r4.refund_idr, 0);

    // T-80: percent_of_total on 1 March -> 50% of 3,363,800 = 1,681,900, clamped to paid 1,009,140.
    const totalBasis = await seedBooking({
      reference: 'EXV-2027-00080',
      status: 'confirmed',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      totalIdr: 3_363_800,
      paidIdr: 1_009_140,
      refundBasis: 'percent_of_total',
    });
    await setClock('2027-03-01T02:00:00Z');
    const r5 = (await app.ask(null, 'GET', `/public/bookings/${totalBasis.token}/cancel-preview`)).json();
    assert.equal(r5.percent, 50);
    assert.equal(r5.refund_idr, 1_009_140);
  });

  test('T-81 forbids cancellation on arrival day and for checked-in bookings', async () => {
    await setClock('2027-03-12T02:00:00Z'); // Arrival date today in hotel time.
    const arrivingToday = await seedBooking({
      reference: 'EXV-2027-00081',
      status: 'confirmed',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
    });
    const checkedIn = await seedBooking({
      reference: 'EXV-2027-00812',
      status: 'checked_in',
      checkIn: '2027-03-15',
      checkOut: '2027-03-17',
    });

    assert.equal((await app.ask(null, 'GET', `/public/bookings/${arrivingToday.token}`)).json().can_cancel, false);
    assert.equal(
      (await app.ask(null, 'GET', `/public/bookings/${arrivingToday.token}/cancel-preview`)).json().allowed,
      false,
    );
    assert.equal(
      (
        await app.ask(null, 'POST', `/public/bookings/${arrivingToday.token}/requests`, {
          type: 'cancel',
          message: 'Please cancel my stay',
        })
      ).statusCode,
      409,
    );

    assert.equal((await app.ask(null, 'GET', `/public/bookings/${checkedIn.token}`)).json().can_cancel, false);
    assert.equal(
      (
        await app.ask(null, 'POST', `/public/bookings/${checkedIn.token}/requests`, {
          type: 'cancel',
          message: 'Please cancel my stay',
        })
      ).statusCode,
      409,
    );
  });

  test('T-82 replaces open request (max 1 open), sends M07 to owner/manager/front desk, validates 3..1000 chars', async () => {
    await setClock('2027-02-20T02:00:00Z');
    app.sent.length = 0;
    const seeded = await seedBooking({ reference: 'EXV-2027-00082', status: 'confirmed' });

    const req1 = await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'cancel',
      message: 'Plans changed, need to cancel.',
    });
    assert.equal(req1.statusCode, 201);
    assert.equal(req1.json().type, 'cancel');

    // M07 sent to owner, manager, and reservations (front desk), and staff_alerts created.
    const m07Recipients = app.sent.filter((m) => m.subject.includes('EXV-2027-00082')).map((m) => m.to);
    assert.ok(m07Recipients.includes('owner@example.test'));
    assert.ok(m07Recipients.includes('manager@example.test'));
    assert.ok(m07Recipients.includes('reservations@example.test'));

    const alerts = await app.sql(
      "SELECT id FROM staff_alerts WHERE reservation_id = $1 AND alert_type = 'guest_booking_request'",
      [seeded.reservationId],
    );
    assert.ok(alerts.length >= 1);

    // Second request replaces first type & text (still 1 open request, booking unchanged).
    const req2 = await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'change',
      message: 'Actually, please move dates by 1 day.',
    });
    assert.equal(req2.statusCode, 201);
    assert.equal(req2.json().type, 'change');

    const openRows = await app.sql(
      "SELECT type, message FROM booking_requests WHERE reservation_id = $1 AND status = 'open'",
      [seeded.reservationId],
    );
    assert.equal(openRows.length, 1);
    assert.equal(openRows[0].type, 'change');
    assert.equal(openRows[0].message, 'Actually, please move dates by 1 day.');

    const [bookingRow] = await app.sql('SELECT status FROM reservations WHERE id = $1', [seeded.reservationId]);
    assert.equal(bookingRow.status, 'confirmed');

    // 2-char message fails validation.
    const shortRes = await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'change',
      message: 'hi',
    });
    assert.equal(shortRes.statusCode, 400);
    assert.equal(shortRes.json().code, 'VALIDATION_FAILED');
  });

  test('T-83 staff cancels booking (frees nights, returns voucher, M04) and processes refund (M05, refund status, no Pay)', async () => {
    await setClock('2027-02-25T02:00:00Z');
    await app.sql('UPDATE promo_codes SET uses_count = 1 WHERE id = $1', [promoId]);
    const seeded = await seedBooking({
      reference: 'EXV-2027-00083',
      status: 'confirmed',
      promoCodeId: promoId,
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      totalIdr: 3_363_800,
      paidIdr: 1_009_140,
    });
    // Allocate confirmed nights and an open payment link.
    await app.sql(
      `INSERT INTO unit_nights (account_id, unit_id, night_date, kind, reservation_item_id)
       VALUES ($1, $2, '2027-03-12', 'confirmed', $3), ($1, $2, '2027-03-13', 'confirmed', $3)`,
      [app.a.accountId, unitIds[0], seeded.itemIds[0]],
    );
    await app.sql(
      `INSERT INTO payments (account_id, reservation_id, invoice_number, provider, amount_idr, status)
       VALUES ($1, $2, 'EXV-2027-00083-P2', 'xendit', 2354660, 'pending')`,
      [app.a.accountId, seeded.reservationId],
    );

    // Guest sends cancel request on 25 Feb (15 days left -> 100% refund = 1,009,140).
    await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'cancel',
      message: 'Please cancel this reservation.',
    });
    app.sent.length = 0;

    // Staff cancels booking.
    const cancelRes = await app.ask('owner', 'POST', `/admin/bookings/${seeded.reservationId}/cancel`, {
      reason: 'Approved guest cancellation request',
    });
    assert.equal(cancelRes.statusCode, 200);
    const cancelled = cancelRes.json();
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.refund_idr, 1_009_140);
    assert.ok(cancelled.refund_id);

    // Nights freed, payment link expired, voucher returned, M04 sent.
    assert.equal(
      (await app.sql('SELECT 1 FROM unit_nights WHERE reservation_item_id = $1', [seeded.itemIds[0]])).length,
      0,
    );
    assert.equal(
      (await app.sql("SELECT status FROM payments WHERE invoice_number = 'EXV-2027-00083-P2'"))[0].status,
      'expired',
    );
    assert.equal(
      Number((await app.sql('SELECT uses_count FROM promo_codes WHERE id = $1', [promoId]))[0].uses_count),
      0,
    );
    assert.ok(
      app.sent.some(
        (m) => m.to === seeded.email && m.subject.includes('Booking cancelled') && m.text.includes('1,009,140'),
      ),
    );

    // Guest page shows refund waiting and NO Pay action.
    const pageWaiting = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(pageWaiting.status, 'cancelled');
    assert.equal(pageWaiting.refund_summary.state, 'waiting');
    assert.equal(pageWaiting.can_pay_balance, false);
    assert.equal(pageWaiting.actions.includes('pay'), false);
    assert.equal(pageWaiting.actions.includes('pay_balance'), false);

    // Staff processes refund -> M05 sent with amount, date and bank ref; guest page shows sent.
    app.sent.length = 0;
    const procRes = await app.ask('accountant', 'POST', `/admin/refunds/${cancelled.refund_id}/process`, {
      approved_amount_idr: 1_009_140,
      reference_note: 'BCA-TRF-20270225',
    });
    assert.equal(procRes.statusCode, 200);
    assert.ok(
      app.sent.some(
        (m) =>
          m.to === seeded.email &&
          m.subject.includes('Refund sent') &&
          m.text.includes('1,009,140') &&
          m.text.includes('BCA-TRF-20270225'),
      ),
    );

    const pageSent = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(pageSent.refund_summary.state, 'sent');
    assert.equal(pageSent.refund_summary.reference_note, 'BCA-TRF-20270225');
    assert.equal(pageSent.paid_idr, 0); // payments (1,009,140) - refunds (1,009,140) = 0 (4.2.3).
  });

  test('T-84 staff declines change request with reply -> status declined, M06 sent, dates & price unchanged', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({ reference: 'EXV-2027-00084', status: 'confirmed' });
    const reqRes = await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'change',
      message: 'Can we shift arrival to 15 March?',
    });
    const requestId = reqRes.json().request_id;
    app.sent.length = 0;

    const closeRes = await app.ask(
      'reservations',
      'POST',
      `/admin/bookings/${seeded.reservationId}/requests/${requestId}/close`,
      {
        status: 'declined',
        reply: 'Sorry, we are fully booked on 15 March.',
      },
    );
    assert.equal(closeRes.statusCode, 200);
    assert.equal(closeRes.json().status, 'declined');

    // M06 sent with reply; dates & price unchanged.
    assert.ok(
      app.sent.some(
        (m) =>
          m.to === seeded.email &&
          m.text.includes('Sorry, we are fully booked on 15 March.') &&
          m.text.includes(seeded.token),
      ),
    );
    const afterPage = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(afterPage.check_in, '2027-03-12');
    assert.equal(afterPage.total_idr, 3_363_800);
    assert.equal(afterPage.open_request, null);
    assert.equal(afterPage.last_closed_request.status, 'declined');
  });

  test('T-89 enforces 10 code verify tries per minute per IP and supports guest sign-in & booking list (A12-A16)', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({
      reference: 'EXV-2027-00089',
      status: 'confirmed',
      email: 'signin-t89@example.test',
    });
    app.sent.length = 0;

    // A12: send sign-in code.
    const sendRes = await app.ask(
      null,
      'POST',
      '/public/auth/code',
      { email: seeded.email, turnstile_token: DEV_TURNSTILE_TOKEN },
      'hotel-a',
      { 'x-forwarded-for': '10.10.0.89' },
    );
    assert.equal(sendRes.statusCode, 200);
    const codeEmail = app.sent.find((m) => m.to === seeded.email);
    assert.ok(codeEmail);

    // 4.7.3: the same address gets no second code for 60 seconds, also from a different network address.
    const askAgain = (ip: string) =>
      app.ask(
        null,
        'POST',
        '/public/auth/code',
        { email: seeded.email, turnstile_token: DEV_TURNSTILE_TOKEN },
        'hotel-a',
        { 'x-forwarded-for': ip },
      );
    const startedAt = clock;
    assert.equal((await askAgain('10.10.0.92')).json().code, 'CODE_WAIT');
    // After 60 seconds it works, up to 5 codes in 1 hour.
    for (let i = 1; i <= 4; i++) {
      clock = new Date(startedAt.getTime() + i * 61_000);
      assert.equal((await askAgain(`10.10.1.${i}`)).statusCode, 200);
    }
    clock = new Date(startedAt.getTime() + 5 * 61_000);
    assert.equal((await askAgain('10.10.1.5')).statusCode, 429);
    const lastCode = /\b(\d{6})\b/.exec(app.sent.filter((m) => m.to === seeded.email).at(-1)?.text ?? '')?.[1];
    assert.ok(lastCode);
    assert.equal(app.sent.filter((m) => m.to === seeded.email).length, 5);
    clock = startedAt;

    // Send 10 verify requests from IP 10.10.0.90 (all within rate limit), then 11th MUST get 429.
    for (let i = 0; i < 10; i++) {
      const r = await app.ask(
        null,
        'POST',
        '/public/auth/verify',
        { email: `other${i}@example.test`, code: '000000' },
        'hotel-a',
        { 'x-forwarded-for': '10.10.0.90' },
      );
      assert.equal(r.statusCode, 400);
    }
    const eleventh = await app.ask(
      null,
      'POST',
      '/public/auth/verify',
      { email: 'other11@example.test', code: '000000' },
      'hotel-a',
      { 'x-forwarded-for': '10.10.0.90' },
    );
    assert.equal(eleventh.statusCode, 429);
    assert.equal(eleventh.json().code, 'TOO_MANY_ATTEMPTS');

    // Verify valid code from clean IP -> gets guest session cookie -> A16 lists bookings with re-derived HMAC token.
    const okVerify = await app.ask(
      null,
      'POST',
      '/public/auth/verify',
      { email: seeded.email, code: lastCode },
      'hotel-a',
      { 'x-forwarded-for': '10.10.0.91' },
    );
    assert.equal(okVerify.statusCode, 200);
    const setCookie = String(okVerify.headers['set-cookie'] ?? '');
    const guestCookie = setCookie.split(';')[0] ?? '';
    assert.ok(guestCookie.startsWith('rzv_guest='));

    const myBookings = await app.ask(null, 'GET', '/public/me/bookings', undefined, 'hotel-a', {
      cookie: guestCookie,
    });
    assert.equal(myBookings.statusCode, 200);
    const list = myBookings.json();
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].reference, 'EXV-2027-00089');
    assert.equal(list.items[0].booking_token, seeded.token);

    // A15: logout ends session.
    const logoutRes = await app.ask(null, 'POST', '/public/auth/logout', undefined, 'hotel-a', {
      cookie: guestCookie,
    });
    assert.equal(logoutRes.statusCode, 200);
    assert.equal(
      (await app.ask(null, 'GET', '/public/me/bookings', undefined, 'hotel-a', { cookie: guestCookie })).statusCode,
      401,
    );
  });

  test('T-90 returns LINK_INVALID for first 30 wrong tokens and 429 for 31st AND valid token from same IP', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({ reference: 'EXV-2027-00090', status: 'confirmed' });
    const ipHeader = { 'x-forwarded-for': '10.10.0.200' };

    for (let i = 1; i <= 30; i++) {
      const r = await app.ask(
        null,
        'GET',
        `/public/bookings/wrong-token-attempt-${String(i).padStart(4, '0')}`,
        undefined,
        'hotel-a',
        ipHeader,
      );
      assert.equal(r.statusCode, 404);
      assert.equal(r.json().code, 'LINK_INVALID');
    }

    // 31st wrong token gets 429.
    const wrong31 = await app.ask(
      null,
      'GET',
      '/public/bookings/wrong-token-attempt-0031',
      undefined,
      'hotel-a',
      ipHeader,
    );
    assert.equal(wrong31.statusCode, 429);
    assert.equal(wrong31.json().code, 'RATE_LIMITED');

    // Valid token from the SAME IP is ALSO refused with 429!
    const validSameIp = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`, undefined, 'hotel-a', ipHeader);
    assert.equal(validSameIp.statusCode, 429);
    assert.equal(validSameIp.json().code, 'RATE_LIMITED');

    // Different IP still works cleanly.
    const validOtherIp = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`, undefined, 'hotel-a', {
      'x-forwarded-for': '10.10.0.201',
    });
    assert.equal(validOtherIp.statusCode, 200);
  });

  test('T-92 lists all rooms with rates/guests and lists staff-added charges with date and amount', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({
      reference: 'EXV-2027-00092',
      status: 'confirmed',
      roomsCount: 2,
    });

    const addRes = await app.ask(
      'owner',
      'POST',
      `/admin/bookings/${seeded.reservationId}/bill/charges`,
      {
        category: 'drink',
        amount_idr: 50_000,
        quantity: 1,
        note: 'Airport coconut drink',
        part: 'B',
        no_tax: true,
        reason: 'Complimentary tax waiver for minibar',
      },
      'hotel-a',
      { 'idempotency-key': 'idem-t92-charge' },
    );
    assert.equal(addRes.statusCode, 201);

    const page = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(page.rooms.length, 2);
    assert.equal(page.rooms[0].rate_name, 'Saved Standard Rate');
    assert.equal(page.rooms[1].rate_name, 'Saved Standard Rate');
    assert.equal(page.rooms[0].adults, 2);
    assert.equal(page.rooms[1].children, 1);

    const foundCharge = page.added_charges.find(
      (c: { description: string; amount_idr: number; date: string }) =>
        c.description.includes('Airport coconut drink') && c.amount_idr === 50_000 && c.date === '2027-02-20',
    );
    assert.ok(foundCharge);
  });

  test('T-93 and T-94 show hold time left + Pay, paid_needs_rebooking without Pay, and exact fallback text', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const holdBooking = await seedBooking({
      reference: 'EXV-2027-00931',
      status: 'hold',
      paidIdr: 0,
      holdExpiresAt: new Date('2027-02-20T02:45:00Z'),
    });
    const rebookBooking = await seedBooking({
      reference: 'EXV-2027-00932',
      status: 'paid_needs_rebooking',
      paidIdr: 1_009_140,
    });

    const holdPage = (await app.ask(null, 'GET', `/public/bookings/${holdBooking.token}`)).json();
    assert.equal(holdPage.hold_expires_at, '2027-02-20T02:45:00.000Z');
    assert.ok(holdPage.actions.includes('pay'));

    const rebookPage = (await app.ask(null, 'GET', `/public/bookings/${rebookBooking.token}`)).json();
    assert.equal(rebookPage.status, 'paid_needs_rebooking');
    assert.deepEqual(rebookPage.actions, ['receipts', 'whatsapp']);
    assert.equal(rebookPage.can_pay_balance, false);

    // T-94 exact fallback copy in i18n.
    assert.equal(messages('en').guest.bookingLoadError, 'We cannot show your booking now. Try again.');
    assert.equal(messages('en').guest.resultInvalidLink, 'This link is not valid.');
  });

  test('T-100 records hotel-time request date shown first to staff, shows open request, and offers change-only on arrival date', async () => {
    await setClock('2027-02-20T02:00:00Z'); // 20 Feb 10:00 hotel time.
    const seeded = await seedBooking({
      reference: 'EXV-2027-00100',
      status: 'confirmed',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
    });

    const postRes = await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
      type: 'cancel',
      message: 'Need to cancel my booking from 20 Feb.',
    });
    assert.equal(postRes.statusCode, 201);
    assert.equal(postRes.json().requested_date, '2027-02-20');

    // Staff requests endpoint returns requested_date first.
    const staffReqs = (await app.ask('owner', 'GET', `/admin/bookings/${seeded.reservationId}/requests`)).json();
    assert.equal(staffReqs.items.length, 1);
    assert.equal(staffReqs.items[0].requested_date, '2027-02-20');

    // Guest page shows the open request.
    const guestBefore = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(guestBefore.open_request.type, 'cancel');
    assert.equal(guestBefore.open_request.requested_date, '2027-02-20');
    assert.equal(guestBefore.open_request.message, 'Need to cancel my booking from 20 Feb.');

    // On arrival date (12 March), ONLY change is offered (cancel is false/refused, change works).
    await setClock('2027-03-12T02:00:00Z');
    const guestArrival = (await app.ask(null, 'GET', `/public/bookings/${seeded.token}`)).json();
    assert.equal(guestArrival.can_cancel, false);
    assert.equal(guestArrival.can_request_change, true);

    assert.equal(
      (
        await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
          type: 'cancel',
          message: 'Trying to cancel on arrival day',
        })
      ).statusCode,
      409,
    );
    assert.equal(
      (
        await app.ask(null, 'POST', `/public/bookings/${seeded.token}/requests`, {
          type: 'change',
          message: 'Can we change room type on arrival day?',
        })
      ).statusCode,
      201,
    );
  });

  test('T-103 answers 95/100 booking reads under 300ms and refuses cross-site cancel requests with 403', async () => {
    await setClock('2027-02-20T02:00:00Z');
    const seeded = await seedBooking({ reference: 'EXV-2027-00103', status: 'confirmed' });

    // 4.11.4: 100 reads of one booking, p95 < 300 ms.
    const times: number[] = [];
    for (let i = 0; i < 100; i++) {
      const start = performance.now();
      const res = await app.ask(null, 'GET', `/public/bookings/${seeded.token}`);
      times.push(performance.now() - start);
      assert.equal(res.statusCode, 200);
    }
    times.sort((a, b) => a - b);
    const p95 = times[94] as number;
    assert.ok(p95 < 300, `Expected p95 < 300ms, got ${p95.toFixed(1)}ms`);

    // 4.11.6: cross-site Origin header AND Sec-Fetch-Site: cross-site are both refused with 403.
    const crossOrigin = await app.ask(
      null,
      'POST',
      `/public/bookings/${seeded.token}/requests`,
      { type: 'cancel', message: 'Cross-site forged cancel' },
      'hotel-a',
      { origin: 'https://evil-site.example' },
    );
    assert.equal(crossOrigin.statusCode, 403);
    assert.equal(crossOrigin.json().code, 'FORBIDDEN');

    const crossFetch = await app.ask(
      null,
      'POST',
      `/public/bookings/${seeded.token}/requests`,
      { type: 'cancel', message: 'Cross-site fetch cancel' },
      'hotel-a',
      { 'sec-fetch-site': 'cross-site' },
    );
    assert.equal(crossFetch.statusCode, 403);
    assert.equal(crossFetch.json().code, 'FORBIDDEN');
  });
});
