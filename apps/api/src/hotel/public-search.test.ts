// Public room search (A02), room detail (A03) and anonymous search logs (3.2.1 to 3.2.14) against a real database.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { startTestServer } from '../testing.ts';

// 1 February 2027, 08:00 in Bali (Asia/Makassar).
const NOW = new Date('2027-02-01T00:00:00Z');

describe('public room search and offers (A02, A03)', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let gardenTypeId: number;
  let gardenUnitIds: number[] = [];
  let suiteTypeId: number;
  let suiteUnitId: number;
  let flexPlanId: number;
  let nonRefPlanId: number;

  before(async () => {
    app = await startTestServer(() => NOW, { withSampleBooking: false });
    hotel = app.a.propertyId;
    for (const table of [
      'iot_commands',
      'iot_unit_devices',
      'iot_integrations',
      'department_issues',
      'department_notification_rules',
      'staff_alerts',
      'folio_lines',
      'charge_categories',
      'payments',
      'consents',
      'payment_schedules',
      'reservation_addons',
      'reservation_item_nights',
      'reservation_items',
      'reservations',
      'search_logs',
      'unit_photos',
      'unit_nights',
      'blocks',
      'unit_links',
      'rate_plan_date_overrides',
      'unit_rate_plans',
      'season_rates',
      'date_overrides',
      'weekday_rules',
      'rate_plans',
      'policies',
      'promo_codes',
      'units',
      'unit_types',
    ]) {
      await app.sql(`DELETE FROM ${table} WHERE account_id = $1`, [app.a.accountId]);
    }
    await app.sql('UPDATE properties SET onboarding_completed_at = NOW() WHERE id = $1', [hotel]);

    // 1 pooled room type with 3 Garden Villas (matching T-09 to T-14 example).
    const garden = await app.ask('owner', 'POST', '/admin/room-types', {
      property_id: hotel,
      code: 'GARDEN',
      name: 'Garden Villa',
      inventory_mode: 'pooled',
      short_description: 'Private garden villa with pool',
      description: 'Quiet one-bedroom villa surrounded by tropical garden.',
      before_you_book_notes: 'Steps lead to the garden deck.',
      bedrooms: 1,
      bathrooms: 1,
      size_sqm: 75,
      bed_setup: '1 King bed',
      guests_included: 2,
      max_guests: 3,
      base_rate_idr: 1_000_000,
      extra_guest_fee_idr: 250_000,
      cleaning_fee_idr: 200_000,
      translations: {
        id: {
          name: 'Vila Taman',
          short_description: 'Vila taman pribadi dengan kolam',
          before_you_book_notes: 'Ada tangga menuju dek taman.',
        },
      },
    });
    assert.equal(garden.statusCode, 201, garden.body);
    gardenTypeId = garden.json().id;

    gardenUnitIds = [];
    for (const n of [1, 2, 3]) {
      const unit = await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: gardenTypeId,
        code: `GV${n}`,
        name: `Garden Villa ${n}`,
      });
      assert.equal(unit.statusCode, 201, unit.body);
      gardenUnitIds.push(unit.json().id);
    }

    // 1 unique single room that is cheaper (T-09: standalone room card, sorted lowest first).
    const suite = await app.ask('owner', 'POST', '/admin/room-types', {
      property_id: hotel,
      code: 'STUDIO',
      name: 'Studio Room',
      inventory_mode: 'unique',
      short_description: 'Cozy studio for 2',
      bedrooms: 1,
      bathrooms: 1,
      guests_included: 2,
      max_guests: 3,
      base_rate_idr: 700_000,
      extra_guest_fee_idr: 100_000,
      cleaning_fee_idr: 0,
    });
    assert.equal(suite.statusCode, 201, suite.body);
    suiteTypeId = suite.json().id;
    const suiteRoom = await app.ask('owner', 'POST', '/admin/rooms', {
      room_type_id: suiteTypeId,
      code: 'ST1',
      name: 'Lotus Studio',
    });
    assert.equal(suiteRoom.statusCode, 201, suiteRoom.body);
    suiteUnitId = suiteRoom.json().id;

    // 2 policies and 2 public rate plans: flexible (14d 100% refund, 30% deposit) and non-refundable (-5% off, 100% deposit).
    const flexPol = await app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'FLEX14',
      name: 'Flexible 14 days',
      preset: 'flexible',
      windows: [{ days_before: 14, refund_percent: 100 }],
      deposit_percent: 30,
      balance_due_days: 14,
      description: 'Free cancel up to 14 days before arrival.',
      translations: { id: { description: 'Batal gratis sampai 14 hari sebelum tiba.' } },
    });
    assert.equal(flexPol.statusCode, 201, flexPol.body);

    const nonRefPol = await app.ask('owner', 'POST', '/admin/policies', {
      property_id: hotel,
      code: 'NONREF',
      name: 'Non-refundable',
      preset: 'non_refundable',
      windows: [],
      deposit_percent: 100,
      balance_due_days: 0,
      description: 'No refund after booking.',
    });
    assert.equal(nonRefPol.statusCode, 201, nonRefPol.body);

    const flex = await app.ask('owner', 'POST', '/admin/rate-plans', {
      property_id: hotel,
      policy_id: flexPol.json().id,
      code: 'FLEX',
      name: 'Flexible Rate',
      derivation_type: 'none',
      derivation_value: 0,
      meals_included: 'breakfast',
      translations: { id: { name: 'Tarif Fleksibel' } },
      room_ids: [...gardenUnitIds, suiteUnitId],
    });
    assert.equal(flex.statusCode, 201, flex.body);
    flexPlanId = flex.json().id;

    const nonRef = await app.ask('owner', 'POST', '/admin/rate-plans', {
      property_id: hotel,
      policy_id: nonRefPol.json().id,
      code: 'SAVER',
      name: 'Non-refundable Saver',
      derivation_type: 'percent',
      derivation_value: 10, // +10% so Flexible stays cheapest for exact T-10 check
      meals_included: 'none',
      room_ids: gardenUnitIds,
    });
    assert.equal(nonRef.statusCode, 201, nonRef.body);
    nonRefPlanId = nonRef.json().id;

    // Voucher WELCOME10 (10% off).
    const voucher = await app.ask('owner', 'POST', '/admin/vouchers', {
      property_id: hotel,
      code: 'WELCOME10',
      discount_type: 'percent',
      discount_value: 10,
      min_nights: 1,
    });
    assert.equal(voucher.statusCode, 201, voucher.body);

    // Upload a photo on Garden Villa type.
    const image = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#2a5adb' } })
      .jpeg()
      .toBuffer();
    const form = new FormData();
    form.set('room_type_id', String(gardenTypeId));
    form.set('alt_text', 'Garden Villa pool');
    form.set('file', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), 'pool.jpg');
    const photo = await app.ask('owner', 'POST', '/admin/photos', form);
    assert.equal(photo.statusCode, 201, photo.body);
  });

  after(() => app.stop());

  test('T-09 T-10 T-11 A02 returns sorted cards, exact rupiah totals with/without voucher, and logs search without PII', async () => {
    const res = await app.ask(
      null,
      'GET',
      '/public/search?check_in=2027-03-12&check_out=2027-03-14&adults=2&child_ages=8,3&voucher_code=welcome10&currency=AUD',
    );
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.nights, 2);
    assert.deepEqual(body.voucher, { code: 'WELCOME10', valid: true });
    assert.equal(body.unavailable_reason, null);
    assert.deepEqual(body.alternatives, []);
    // Studio (unique) is cheaper than Garden Villa (pooled), so it sorts first (T-09).
    assert.deepEqual(
      body.offers.map((o: { offer_id: string }) => o.offer_id),
      [`room:${suiteUnitId}`, `type:${gardenTypeId}`],
    );
    const garden = body.offers[1];
    assert.equal(garden.name, 'Garden Villa');
    assert.equal(garden.rooms_left, 3);
    assert.equal(garden.total_idr, 2_940_300);
    assert.equal(garden.original_total_idr, 3_267_000);
    assert.equal(garden.per_night_idr, 1_470_150);
    assert.equal(garden.free_cancel_until, '2027-02-26');
    assert.equal(garden.photo.alt_text, 'Garden Villa pool');
    assert.equal(garden.plans.length, 2);
    assert.equal(garden.plans[0].rate_plan_id, flexPlanId);
    assert.equal(garden.plans[1].rate_plan_id, nonRefPlanId);

    // Invalid voucher returns normal prices and voucher.valid = false (T-11).
    const bad = await app.ask(
      null,
      'GET',
      '/public/search?check_in=2027-03-12&check_out=2027-03-14&adults=2&child_ages=8,3&voucher_code=WRONG99',
    );
    assert.equal(bad.statusCode, 200, bad.body);
    assert.deepEqual(bad.json().voucher, { code: 'WRONG99', valid: false });
    assert.equal(bad.json().offers[1].total_idr, 3_267_000);
    assert.equal(bad.json().offers[1].original_total_idr, null);

    // Anonymous search logs were recorded (3.2.12).
    const logs = await app.sql(
      'SELECT check_in, check_out, nights, adults, children, result, display_currency FROM search_logs ORDER BY id',
    );
    assert.equal(logs.length, 2);
    assert.equal(logs[0].result, 'available');
    assert.equal(logs[0].adults, 2);
    assert.equal(logs[0].children, 2);
    assert.equal(logs[0].display_currency, 'AUD');
  });

  test('T-13 A03 returns room details, localized text, photos, before-you-book notes and plans; enforces hotel separation', async () => {
    const en = await app.ask(
      null,
      'GET',
      `/public/offers/type:${gardenTypeId}?check_in=2027-03-12&check_out=2027-03-14&adults=2&child_ages=8,3&voucher_code=WELCOME10&locale=en`,
    );
    assert.equal(en.statusCode, 200, en.body);
    const body = en.json();
    assert.equal(body.name, 'Garden Villa');
    assert.equal(body.before_you_book_notes, 'Steps lead to the garden deck.');
    assert.equal(body.size_sqm, 75);
    assert.equal(body.bed_setup, '1 King bed');
    assert.equal(body.photos.length, 1);
    assert.match(body.photos[0].url_400, /\/400$/);
    assert.match(body.photos[0].url_800, /\/800$/);
    assert.equal(body.plans[0].meals, 'breakfast');
    assert.equal(body.plans[0].total_idr, 2_940_300);
    assert.equal(body.plans[0].pay_now_idr, 882_090);
    assert.equal(body.plans[0].free_cancel_until, '2027-02-26');
    assert.equal(body.plans[0].cancel_rule_text, 'Free cancel up to 14 days before arrival.');

    // Indonesian locale returns translated texts (34.4.14).
    const idRes = await app.ask(
      null,
      'GET',
      `/public/offers/type:${gardenTypeId}?check_in=2027-03-12&check_out=2027-03-14&adults=2&locale=id`,
    );
    assert.equal(idRes.statusCode, 200, idRes.body);
    assert.equal(idRes.json().name, 'Vila Taman');
    assert.equal(idRes.json().before_you_book_notes, 'Ada tangga menuju dek taman.');
    assert.equal(idRes.json().plans[0].name, 'Tarif Fleksibel');
    assert.equal(idRes.json().plans[0].cancel_rule_text, 'Batal gratis sampai 14 hari sebelum tiba.');

    // Hotel B cannot open Hotel A's offer (24.2).
    await app.sql('UPDATE properties SET onboarding_completed_at = NOW()', [], app.b.accountId);
    assert.equal(
      (await app.ask(null, 'GET', `/public/offers/type:${gardenTypeId}`, undefined, 'hotel-b')).statusCode,
      404,
    );
    assert.equal((await app.ask(null, 'GET', '/public/offers/bad')).statusCode, 404);
  });

  test('T-14 sold-out dates return NO_ROOMS, up to 4 alternatives within 7 days, and none_available search log', async () => {
    for (const unitId of [...gardenUnitIds, suiteUnitId]) {
      const blocked = await app.ask('owner', 'POST', '/admin/blocks', {
        room_id: unitId,
        from: '2027-04-10',
        to: '2027-04-12',
        block_type: 'closed',
      });
      assert.equal(blocked.statusCode, 201, blocked.body);
    }

    const res = await app.ask(null, 'GET', '/public/search?check_in=2027-04-10&check_out=2027-04-12&adults=2');
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.offers.length, 0);
    assert.equal(body.unavailable_reason, 'NO_ROOMS');
    assert.equal(body.alternatives.length, 4);

    const [latest] = await app.sql('SELECT result FROM search_logs ORDER BY id DESC LIMIT 1');
    assert.equal(latest.result, 'none_available');
  });

  test('validates search date bounds and guest counts', async () => {
    assert.equal(
      (await app.ask(null, 'GET', '/public/search?check_in=2029-01-01&check_out=2029-01-03&adults=2')).json().code,
      'DATE_OUT_OF_RANGE',
    );
    assert.equal(
      (await app.ask(null, 'GET', '/public/search?check_in=2027-03-01&check_out=2027-07-01&adults=2')).json().code,
      'STAY_TOO_LONG',
    );
    assert.equal(
      (await app.ask(null, 'GET', '/public/search?check_in=2027-03-12&check_out=2027-03-14&adults=1&rooms=2')).json()
        .code,
      'TOO_FEW_ADULTS',
    );
    assert.equal(
      (await app.ask(null, 'GET', '/public/search?check_in=2027-03-12&check_out=2027-03-14&adults=2&child_ages=25'))
        .statusCode,
      400,
    );
  });
});
