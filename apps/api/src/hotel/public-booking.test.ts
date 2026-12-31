// Public cart quote (A04) and atomic booking hold (A05) tests covering T-15 to T-35 against a real database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { DEV_TURNSTILE_TOKEN } from '@rezervate/integrations';
import { startTestServer } from '../testing.ts';

const START_NOW = new Date('2027-02-01T00:00:00Z');

describe('public cart quote and room hold (A04, A05)', () => {
  let clock = START_NOW;
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let gardenTypeId: number;
  let gv1Id: number;
  let gv2Id: number;
  let studioUnitId: number;
  let flexPlanId: number;
  let nonRefPlanId: number;
  let payAtHotelPlanId: number;
  let pickupAddonId: number;
  let ipCounter = 10;

  const nextIp = () => `198.51.100.${++ipCounter}`;

  const quote = (body: object, host = 'hotel-a') => app.ask(null, 'POST', '/public/quote', body, host);

  const book = (body: object, opts: { key?: string; ip?: string; host?: string } = {}) =>
    app.ask(null, 'POST', '/public/bookings', body, opts.host ?? 'hotel-a', {
      ...(opts.key !== undefined ? { 'idempotency-key': opts.key } : { 'idempotency-key': randomUUID() }),
      'x-forwarded-for': opts.ip ?? nextIp(),
    });

  before(async () => {
    app = await startTestServer(() => clock, { withSampleBooking: false });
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
      'search_logs',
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

    // 1 pooled room type with 2 Garden Villas (GV1, GV2).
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
      extra_guest_fee_idr: 250_000,
      cleaning_fee_idr: 200_000,
    });
    assert.equal(garden.statusCode, 201, garden.body);
    gardenTypeId = garden.json().id;

    gv1Id = (
      await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: 'GV1',
        name: 'Garden Villa 1',
      })
    ).json().id;
    gv2Id = (
      await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: 'GV2',
        name: 'Garden Villa 2',
      })
    ).json().id;

    // 1 unique single room (Lotus Studio).
    const studioType = (
      await app.ask('owner', 'POST', '/admin/room-types', {
        property_id: hotel,
        code: 'STUDIO',
        name: 'Lotus Studio',
        inventory_mode: 'unique',
        bedrooms: 1,
        bathrooms: 1,
        guests_included: 2,
        max_guests: 2,
        base_rate_idr: 800_000,
      })
    ).json().id;
    studioUnitId = (
      await app.ask('owner', 'POST', '/admin/rooms', { room_type_id: studioType, code: 'ST1', name: 'Lotus Studio' })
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
        description: 'Free cancellation until 14 days before arrival.',
      })
    ).json().id;

    const nonRefPol = (
      await app.ask('owner', 'POST', '/admin/policies', {
        property_id: hotel,
        code: 'NONREF',
        name: 'Non-refundable',
        preset: 'non_refundable',
        windows: [],
        deposit_percent: 100,
        balance_due_days: 0,
        description: 'Non-refundable.',
      })
    ).json().id;

    const payHotelPol = (
      await app.ask('owner', 'POST', '/admin/policies', {
        property_id: hotel,
        code: 'HOTEL0',
        name: 'Pay at hotel',
        preset: 'flexible',
        windows: [{ days_before: 1, refund_percent: 100 }],
        deposit_percent: 0,
        balance_due_days: 0,
        description: 'Pay on arrival.',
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
        room_ids: [gv1Id, gv2Id, studioUnitId],
      })
    ).json().id;

    nonRefPlanId = (
      await app.ask('owner', 'POST', '/admin/rate-plans', {
        property_id: hotel,
        policy_id: nonRefPol,
        code: 'SAVER',
        name: 'Non-refundable Saver',
        derivation_type: 'percent',
        derivation_value: -10,
        meals_included: 'none',
        room_ids: [gv1Id, gv2Id, studioUnitId],
      })
    ).json().id;

    payAtHotelPlanId = (
      await app.ask('owner', 'POST', '/admin/rate-plans', {
        property_id: hotel,
        policy_id: payHotelPol,
        code: 'ATHTL',
        name: 'Pay at Hotel',
        derivation_type: 'none',
        derivation_value: 0,
        meals_included: 'none',
        room_ids: [studioUnitId],
      })
    ).json().id;

    pickupAddonId = (
      await app.ask('owner', 'POST', '/admin/extras', {
        property_id: hotel,
        name: 'Airport Pickup',
        pricing_mode: 'per_stay',
        price_idr: 350_000,
        max_quantity: 2,
      })
    ).json().id;

    await app.ask('owner', 'POST', '/admin/vouchers', {
      property_id: hotel,
      code: 'WELCOME10',
      discount_type: 'percent',
      discount_value: 10,
      min_nights: 1,
    });
    await app.ask('owner', 'POST', '/admin/vouchers', {
      property_id: hotel,
      code: 'LASTONE',
      discount_type: 'fixed_idr',
      discount_value: 100_000,
      min_nights: 1,
      max_uses: 1,
    });
  });

  after(() => app.stop());

  test('T-15 T-17 T-22 A04 quotes exact totals, deposit/balance dates, extras, and refuses POLICY_MISMATCH without reserving', async () => {
    // 2 rooms with different cancel rules -> 409 POLICY_MISMATCH (3.3.4, T-17).
    const mismatch = await quote({
      check_in: '2027-03-12',
      check_out: '2027-03-14',
      adults: 2,
      rooms: [
        { offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId },
        { offer_id: `room:${studioUnitId}`, rate_plan_id: nonRefPlanId },
      ],
    });
    assert.equal(mismatch.statusCode, 409);
    assert.equal(mismatch.json().code, 'POLICY_MISMATCH');

    // Example cart with WELCOME10 + 1 Airport Pickup (350,000) -> 3,363,800 total, 30% deposit = 1,009,140, balance = 2,354,660 by 26 Feb (T-22!).
    const ok = await quote({
      check_in: '2027-03-12',
      check_out: '2027-03-14',
      adults: 2,
      child_ages: [8, 3],
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      extras: [{ addon_id: pickupAddonId, quantity: 1 }],
      voucher_code: 'WELCOME10',
      pay_full: false,
    });
    assert.equal(ok.statusCode, 200, ok.body);
    const body = ok.json();
    assert.equal(body.total_idr, 3_363_800);
    assert.equal(body.pay_now_idr, 1_009_140);
    assert.equal(body.can_choose_deposit, true);
    assert.deepEqual(body.payment_parts, [
      { kind: 'deposit', label: 'Deposit', amount_idr: 1_009_140, due_date: '2027-02-01' },
      { kind: 'balance', label: 'Balance', amount_idr: 2_354_660, due_date: '2027-02-26' },
    ]);
    assert.equal(body.cancel_rule.free_cancel_until, '2027-02-26');
    assert.equal(body.available_extras.length, 1);

    // Quote must reserve NO room nights (3.3.2, T-15).
    const nights = await app.sql('SELECT 1 FROM unit_nights');
    assert.equal(nights.length, 0);
  });

  test('T-24 A05 rejects bad Turnstile token before DB work, and returns all invalid guest fields in one answer', async () => {
    const base = {
      check_in: '2027-03-12',
      check_out: '2027-03-14',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      full_name: 'Ana Dewi',
      email: 'ana@example.test',
      phone: '+6281234567890',
      accept_terms: true,
      expected_total_idr: 2_662_000,
    };

    const badBot = await book({ ...base, turnstile_token: 'wrong-token' });
    assert.equal(badBot.statusCode, 400);
    assert.equal(badBot.json().code, 'BOT_CHECK_FAILED');

    const badFields = await book({
      ...base,
      turnstile_token: DEV_TURNSTILE_TOKEN,
      full_name: '1',
      email: 'not-an-email',
      accept_terms: false,
    });
    assert.equal(badFields.statusCode, 400);
    assert.equal(badFields.json().code, 'VALIDATION_FAILED');
    assert.ok(badFields.json().details.fields.includes('full_name'));
    assert.ok(badFields.json().details.fields.includes('email'));
    assert.ok(badFields.json().details.fields.includes('accept_terms'));
  });

  test('T-25 T-28 T-29 T-31 T-27 T-26 hold lifecycle, price change, idempotency, M02 duplicate hold, 2-hold cap, and do_not_book', async () => {
    const q = (
      await quote({
        check_in: '2027-03-12',
        check_out: '2027-03-14',
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      })
    ).json();

    const makePayload = (overrides: object = {}) => ({
      check_in: '2027-03-12',
      check_out: '2027-03-14',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      full_name: 'Ana Dewi',
      email: 'ana@example.test',
      phone: '+6281234567890',
      marketing_opt_in: true,
      whatsapp_opt_in: true,
      accept_terms: true,
      expected_total_idr: q.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
      ...overrides,
    });

    // T-28: wrong expected_total_idr -> 409 PRICE_CHANGED with new total and zero room held.
    const changed = await book(makePayload({ expected_total_idr: q.total_idr - 10_000 }));
    assert.equal(changed.statusCode, 409);
    assert.equal(changed.json().code, 'PRICE_CHANGED');
    assert.equal(changed.json().new_total_idr, q.total_idr);

    // T-29 & T-31: valid booking + same idempotency key returns identical answer with 1 booking.
    const key = randomUUID();
    const first = await book(makePayload(), { key });
    assert.equal(first.statusCode, 201, first.body);
    const created = first.json();
    assert.equal(created.reference, 'EXV-2027-00001');
    assert.equal(created.status, 'hold');
    assert.equal(created.hold_expires_at, new Date(clock.getTime() + 45 * 60 * 1000).toISOString());
    assert.ok(created.booking_token.length >= 20);

    const replay = await book(makePayload(), { key });
    assert.equal(replay.statusCode, 201);
    assert.deepEqual(replay.json(), created);

    // Same key with different data -> 409 IDEMPOTENCY_CONFLICT.
    const conflict = await book(makePayload({ full_name: 'Different Name' }), { key });
    assert.equal(conflict.statusCode, 409);
    assert.equal(conflict.json().code, 'IDEMPOTENCY_CONFLICT');

    // Verify consents saved (terms + marketing + whatsapp = 3 rows, 3.4.20).
    const consentRows = await app.sql('SELECT type FROM consents ORDER BY type');
    assert.deepEqual(
      consentRows.map((r) => r.type),
      ['marketing', 'terms', 'whatsapp'],
    );

    // T-27: same email + same rooms + same dates with new key -> HOLD_EXISTS and M02 email resent.
    const sentBefore = app.sent.length;
    const dup = await book(makePayload());
    assert.equal(dup.statusCode, 409);
    assert.equal(dup.json().code, 'HOLD_EXISTS');
    assert.equal(dup.json().reference, 'EXV-2027-00001');
    assert.equal(app.sent.length, sentBefore + 1);

    // T-26: 2nd hold on different dates succeeds; 3rd hold for same email returns TOO_MANY_HOLDS.
    const hold2 = await book(makePayload({ check_in: '2027-03-16', check_out: '2027-03-18' }));
    assert.equal(hold2.statusCode, 201, hold2.body);
    const hold3 = await book(makePayload({ check_in: '2027-03-20', check_out: '2027-03-22' }));
    assert.equal(hold3.statusCode, 409);
    assert.equal(hold3.json().code, 'TOO_MANY_HOLDS');

    // Another person types Ana's email. The hold limit still counts, and Ana's record does not change.
    const stranger = { full_name: 'Someone Else', phone: '+6281200000000' };
    const hold4 = await book(makePayload({ ...stranger, check_in: '2027-03-20', check_out: '2027-03-22' }));
    assert.equal(hold4.json().code, 'TOO_MANY_HOLDS');
    await app.sql("UPDATE reservations SET status = 'cancelled' WHERE reference = $1", [hold2.json().reference]);
    const other = await book(makePayload({ ...stranger, check_in: '2027-03-23', check_out: '2027-03-25' }));
    assert.equal(other.statusCode, 201, other.body);
    const names = await app.sql(
      `SELECT r.reference, g.full_name, g.whatsapp_e164 FROM reservations r JOIN guests g ON g.id = r.guest_id
        WHERE g.email = 'ana@example.test' ORDER BY r.reference`,
    );
    assert.deepEqual(
      names.map((row) => [row.reference, row.full_name, row.whatsapp_e164]),
      [
        [created.reference, 'Ana Dewi', '+6281234567890'],
        [hold2.json().reference, 'Ana Dewi', '+6281234567890'],
        [other.json().reference, 'Someone Else', '+6281200000000'],
      ],
    );

    // T-25: do_not_book guest cannot reserve any room.
    await app.sql(
      "INSERT INTO guests (account_id, full_name, email, status) VALUES ($1, 'Blocked Guest', 'blocked@example.test', 'do_not_book')",
      [app.a.accountId],
    );
    const blocked = await book(
      makePayload({ email: 'blocked@example.test', check_in: '2027-03-20', check_out: '2027-03-22' }),
    );
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().code, 'BOOKING_NOT_ALLOWED');
  });

  test('T-32 pay-at-hotel (deposit 0) confirms immediately with no hold expiry', async () => {
    const q = (
      await quote({
        check_in: '2027-04-01',
        check_out: '2027-04-03',
        adults: 2,
        rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: payAtHotelPlanId }],
      })
    ).json();
    assert.equal(q.pay_now_idr, 0);

    const res = await book({
      check_in: '2027-04-01',
      check_out: '2027-04-03',
      adults: 2,
      rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: payAtHotelPlanId }],
      full_name: 'Budi Santoso',
      email: 'budi@example.test',
      phone: '+628111222333',
      accept_terms: true,
      expected_total_idr: q.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(res.statusCode, 201, res.body);
    assert.equal(res.json().status, 'confirmed');
    assert.equal(res.json().hold_expires_at, null);
    assert.equal(res.json().payment_url, null);
  });

  test('T-30 2 guests racing for the last voucher use: 1 succeeds, 1 gets VOUCHER_INVALID', async () => {
    const q = (
      await quote({
        check_in: '2027-04-10',
        check_out: '2027-04-12',
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
        voucher_code: 'LASTONE',
      })
    ).json();
    assert.equal(q.voucher.valid, true);

    const payload = (email: string) => ({
      check_in: '2027-04-10',
      check_out: '2027-04-12',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      voucher_code: 'LASTONE',
      full_name: 'Voucher Guest',
      email,
      phone: '+6281200001111',
      accept_terms: true,
      expected_total_idr: q.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });

    const [a, b] = await Promise.all([book(payload('v1@example.test')), book(payload('v2@example.test'))]);
    assert.equal([a.statusCode, b.statusCode].filter((s) => s === 201).length, 1);
    const loser = a.statusCode === 201 ? b : a;
    assert.equal(loser.statusCode, 400);
    assert.equal(loser.json().code, 'VOUCHER_INVALID');
  });

  test('T-33 20 concurrent guests booking the last free room: exactly 1 succeeds and 19 get ROOM_TAKEN', async () => {
    const q = (
      await quote({
        check_in: '2027-05-01',
        check_out: '2027-05-03',
        adults: 2,
        rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: flexPlanId }],
      })
    ).json();

    const attempts = await Promise.all(
      Array.from({ length: 20 }, (_, idx) =>
        book({
          check_in: '2027-05-01',
          check_out: '2027-05-03',
          adults: 2,
          rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: flexPlanId }],
          full_name: `Race Guest ${idx}`,
          email: `race-${idx}@example.test`,
          phone: '+6281234560000',
          accept_terms: true,
          expected_total_idr: q.total_idr,
          turnstile_token: DEV_TURNSTILE_TOKEN,
        }),
      ),
    );
    assert.equal(attempts.filter((r) => r.statusCode === 201).length, 1);
    assert.equal(attempts.filter((r) => r.statusCode === 409 && r.json().code === 'ROOM_TAKEN').length, 19);
  });

  test('T-34 expired hold is automatically released when a new guest books the same room', async () => {
    const q = (
      await quote({
        check_in: '2027-05-10',
        check_out: '2027-05-12',
        adults: 2,
        rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: flexPlanId }],
      })
    ).json();

    const first = await book({
      check_in: '2027-05-10',
      check_out: '2027-05-12',
      adults: 2,
      rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: flexPlanId }],
      full_name: 'First Guest',
      email: 'exp1@example.test',
      phone: '+6281234560001',
      accept_terms: true,
      expected_total_idr: q.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(first.statusCode, 201, first.body);
    const oldRef = first.json().reference;

    // Advance clock 46 minutes past the 45-minute hold expiry.
    clock = new Date(clock.getTime() + 46 * 60 * 1000);

    const second = await book({
      check_in: '2027-05-10',
      check_out: '2027-05-12',
      adults: 2,
      rooms: [{ offer_id: `room:${studioUnitId}`, rate_plan_id: flexPlanId }],
      full_name: 'Second Guest',
      email: 'exp2@example.test',
      phone: '+6281234560002',
      accept_terms: true,
      expected_total_idr: q.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(second.statusCode, 201, second.body);

    const [oldRow] = await app.sql('SELECT status FROM reservations WHERE reference = $1', [oldRef]);
    assert.equal(oldRow.status, 'expired');
  });

  test('T-35 pooled defragmentation moves an unfixed booking so a longer stay fits', async () => {
    // Ben books 10..12 Jun (gets GV1), Sari books 12..14 Jun (gets GV1 too -> let's force Sari onto GV2 to create fragmentation!).
    const q2 = (
      await quote({
        check_in: '2027-06-10',
        check_out: '2027-06-12',
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      })
    ).json();
    const ben = await book({
      check_in: '2027-06-10',
      check_out: '2027-06-12',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      full_name: 'Ben',
      email: 'ben@example.test',
      phone: '+6281234561111',
      accept_terms: true,
      expected_total_idr: q2.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(ben.statusCode, 201, ben.body);

    const sari = await book({
      check_in: '2027-06-12',
      check_out: '2027-06-14',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      full_name: 'Sari',
      email: 'sari@example.test',
      phone: '+6281234562222',
      accept_terms: true,
      expected_total_idr: q2.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(sari.statusCode, 201, sari.body);

    // Put Sari on GV2 so GV1 has 10..12 and GV2 has 12..14 (fragmented, neither unit free for 10..14).
    const [sariItem] = await app.sql(
      `SELECT ri.id FROM reservation_items ri JOIN reservations r ON r.id = ri.reservation_id WHERE r.reference = $1`,
      [sari.json().reference],
    );
    await app.sql('UPDATE reservation_items SET unit_id = $1 WHERE id = $2', [gv2Id, sariItem.id]);
    await app.sql('UPDATE unit_nights SET unit_id = $1 WHERE reservation_item_id = $2', [gv2Id, sariItem.id]);

    // Now Ana books 10..14 Jun -> Ben moves to GV2 and Ana gets GV1 cleanly!
    const q4 = (
      await quote({
        check_in: '2027-06-10',
        check_out: '2027-06-14',
        adults: 2,
        rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      })
    ).json();
    const ana = await book({
      check_in: '2027-06-10',
      check_out: '2027-06-14',
      adults: 2,
      rooms: [{ offer_id: `type:${gardenTypeId}`, rate_plan_id: flexPlanId }],
      full_name: 'Ana',
      email: 'ana-defrag@example.test',
      phone: '+6281234563333',
      accept_terms: true,
      expected_total_idr: q4.total_idr,
      turnstile_token: DEV_TURNSTILE_TOKEN,
    });
    assert.equal(ana.statusCode, 201, ana.body);

    const [benRow] = await app.sql(
      `SELECT ri.unit_id FROM reservation_items ri JOIN reservations r ON r.id = ri.reservation_id WHERE r.reference = $1`,
      [ben.json().reference],
    );
    const [anaRow] = await app.sql(
      `SELECT ri.unit_id FROM reservation_items ri JOIN reservations r ON r.id = ri.reservation_id WHERE r.reference = $1`,
      [ana.json().reference],
    );
    assert.equal(Number(benRow.unit_id), gv2Id);
    assert.equal(Number(anaRow.unit_id), gv1Id);
  });

  test('a room move checks all nights of the booking that moves (3.4.27, 3.4.23)', async () => {
    const stay = async (offer: string, checkIn: string, checkOut: string, name: string) => {
      const body = {
        check_in: checkIn,
        check_out: checkOut,
        adults: 2,
        rooms: [{ offer_id: offer, rate_plan_id: flexPlanId }],
      };
      const q = (await quote(body)).json();
      return book({
        ...body,
        full_name: name,
        email: `${name.toLowerCase()}-move@example.test`,
        phone: '+6281234567000',
        accept_terms: true,
        expected_total_idr: q.total_idr,
        turnstile_token: DEV_TURNSTILE_TOKEN,
      });
    };
    const nightsOf = async (reference: string) =>
      app.sql(
        `SELECT n.unit_id, to_char(n.night_date, 'YYYY-MM-DD') AS night FROM unit_nights n
           JOIN reservation_items i ON i.id = n.reservation_item_id
           JOIN reservations r ON r.id = i.reservation_id
          WHERE r.reference = $1 ORDER BY n.night_date, n.unit_id`,
        [reference],
      );

    // Ben: GV1 10-14. Sari: GV2 10-12. Tom: GV2 14-16. Neither room is free for 12-16 as it is.
    const ben = await stay(`type:${gardenTypeId}`, '2027-09-10', '2027-09-14', 'Ben');
    const sari = await stay(`room:${gv2Id}`, '2027-09-10', '2027-09-12', 'Sari');
    const tom = await stay(`room:${gv2Id}`, '2027-09-14', '2027-09-16', 'Tom');
    for (const res of [ben, sari, tom]) assert.equal(res.statusCode, 201, res.body);
    const benBefore = await nightsOf(ben.json().reference);
    assert.equal(benBefore.length, 4);

    // Ana wants 12-16. Ben cannot move to GV2, because Sari has 10-12 there. Tom can move to GV1.
    // GV1 is closed for new sales on the 12th. Tom's booking can still move there.
    await app.sql(
      "INSERT INTO date_overrides (account_id, unit_id, night_date, stop_sell) VALUES ($1, $2, '2027-09-12', true)",
      [app.a.accountId, gv1Id],
    );
    // Search must offer the type, though no garden room is free for all 4 nights before the move.
    const query = 'check_in=2027-09-12&check_out=2027-09-16&adults=2';
    const found = (await app.ask(null, 'GET', `/public/search?${query}`)).json();
    const garden = found.offers.find((o: { offer_id: string }) => o.offer_id === `type:${gardenTypeId}`);
    assert.equal(garden?.rooms_left, 1);
    const page = (await app.ask(null, 'GET', `/public/offers/type:${gardenTypeId}?${query}`)).json();
    assert.ok(page.plans.length > 0);
    const ana = await stay(`type:${gardenTypeId}`, '2027-09-12', '2027-09-16', 'Ana');
    assert.equal(ana.statusCode, 201, ana.body);
    assert.deepEqual(await nightsOf(ben.json().reference), benBefore);
    assert.deepEqual(await nightsOf(tom.json().reference), [
      { unit_id: String(gv1Id), night: '2027-09-14' },
      { unit_id: String(gv1Id), night: '2027-09-15' },
    ]);
    // Now both garden rooms are full for those nights, so search hides the type.
    const full = (await app.ask(null, 'GET', `/public/search?${query}`)).json();
    assert.ok(!full.offers.some((o: { offer_id: string }) => o.offer_id === `type:${gardenTypeId}`));
  });
});
