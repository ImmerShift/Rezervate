// Public hotel details (A01), public photos (3.1.12) and date selector calendar (A18) against a real database.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { CalendarDay } from '@rezervate/domain';
import sharp from 'sharp';
import { startTestServer } from '../testing.ts';

// 1 February 2027, 08:00 in Bali (Asia/Makassar).
const NOW = new Date('2027-02-01T00:00:00Z');

describe('public hotel and calendar', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let roomTypeId: number;
  let roomId: number;
  let photoId: number;

  before(async () => {
    app = await startTestServer(() => NOW, { withSampleBooking: false });
    hotel = app.a.propertyId;
    // Remove seeded example rooms/plans so this suite controls every room and price explicitly.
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
      'unit_photos',
      'unit_nights',
      'blocks',
      'unit_links',
      'rate_plan_date_overrides',
      'unit_rate_plans',
      'season_rates',
      'date_overrides',
      'weekday_rules',
      'units',
      'unit_types',
    ]) {
      await app.sql(`DELETE FROM ${table} WHERE account_id = $1`, [app.a.accountId]);
    }
    const type = await app.ask('owner', 'POST', '/admin/room-types', {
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
    assert.equal(type.statusCode, 201, type.body);
    roomTypeId = type.json().id;
    const room = await app.ask('owner', 'POST', '/admin/rooms', {
      room_type_id: roomTypeId,
      code: 'GV1',
      name: 'Garden Villa 1',
    });
    assert.equal(room.statusCode, 201, room.body);
    roomId = room.json().id;

    // Link the seeded public rate plan to GV1.
    const [plan] = await app.sql('SELECT id FROM rate_plans WHERE property_id = $1 LIMIT 1', [hotel]);
    await app.sql(
      'INSERT INTO unit_rate_plans (account_id, property_id, rate_plan_id, unit_id) VALUES ($1, $2, $3, $4)',
      [app.a.accountId, hotel, Number(plan.id), roomId],
    );

    // Upload a real photo for the room type.
    const image = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#3a6b5c' } })
      .jpeg()
      .toBuffer();
    const form = new FormData();
    form.set('room_type_id', String(roomTypeId));
    form.set('alt_text', 'Garden Villa exterior');
    form.set('file', new Blob([new Uint8Array(image)], { type: 'image/jpeg' }), 'villa.jpg');
    const uploaded = await app.ask('owner', 'POST', '/admin/photos', form);
    assert.equal(uploaded.statusCode, 201, uploaded.body);
    photoId = uploaded.json().id;
  });

  after(() => app.stop());

  test('A01 returns hotel brand, photo, enabled currencies, limits, hotel today and privacy notice', async () => {
    // Enable AUD and USD, seed fresh AUD rate and stale (>72h) USD rate.
    const settings = (await app.ask('owner', 'GET', '/admin/settings')).json();
    assert.equal(
      (
        await app.ask('owner', 'PATCH', '/admin/settings', {
          version: settings.version,
          currencies: ['AUD', 'USD'],
        })
      ).statusCode,
      200,
    );
    await app.sql(
      `INSERT INTO exchange_rates (currency, idr_per_unit, fetched_at)
       VALUES ('AUD', '10500', $1), ('USD', '16000', $2)
       ON CONFLICT (currency) DO UPDATE SET idr_per_unit = EXCLUDED.idr_per_unit, fetched_at = EXCLUDED.fetched_at`,
      [NOW.toISOString(), new Date(NOW.getTime() - 73 * 60 * 60 * 1000).toISOString()],
    );

    const loaded = await app.ask(null, 'GET', '/public/hotel?locale=en');
    assert.equal(loaded.statusCode, 200, loaded.body);
    const body = loaded.json();
    assert.equal(body.hotel.today, '2027-02-01');
    assert.equal(body.hotel.takes_bookings, false);
    assert.deepEqual(body.hotel.photo, {
      id: photoId,
      url_400: `/api/public/photos/${photoId}/400`,
      url_800: `/api/public/photos/${photoId}/800`,
      alt_text: 'Garden Villa exterior',
    });
    assert.deepEqual(body.languages, ['en', 'id']);
    // AUD is fresh -> shown; USD is older than 72h -> hidden (7.3.10).
    assert.deepEqual(
      body.currencies.map((item: { code: string; idr_per_unit: number }) => [item.code, item.idr_per_unit]),
      [['AUD', 10_500]],
    );
    assert.equal(body.limits.max_nights, 90);
    assert.equal(body.limits.max_rooms, 9);
    assert.equal(body.limits.max_days_ahead, 540);
    assert.ok(body.privacy_notice.length > 20);

    // Public photo serves 400 and 800 webp copies for this hotel, and 404 for another hotel (24.2).
    const small = await app.ask(null, 'GET', `/public/photos/${photoId}/400`);
    assert.equal(small.statusCode, 200);
    assert.equal(small.headers['content-type'], 'image/webp');
    const large = await app.ask(null, 'GET', `/public/photos/${photoId}/800`);
    assert.equal(large.statusCode, 200);
    assert.equal((await app.ask(null, 'GET', `/public/photos/${photoId}/400`, undefined, 'hotel-b')).statusCode, 404);
    assert.equal((await app.ask(null, 'GET', `/public/photos/${photoId}/original`)).statusCode, 404);

    // Unknown locale falls back to English instead of 400 (34.4.18).
    const fallback = await app.ask(null, 'GET', '/public/hotel?locale=fr');
    assert.equal(fallback.statusCode, 200);
    assert.match(fallback.json().privacy_notice, /privacy|data|hotel/i);

    // Offline-only room types and inactive hotels cannot expose photos publicly.
    await app.sql('UPDATE units SET bookable_online = false WHERE id = $1', [roomId]);
    assert.equal((await app.ask(null, 'GET', `/public/photos/${photoId}/400`)).statusCode, 404);
    assert.equal((await app.ask(null, 'GET', '/public/hotel')).json().hotel.photo, null);
    await app.sql('UPDATE units SET bookable_online = true WHERE id = $1', [roomId]);

    await app.sql('UPDATE properties SET is_active = false WHERE id = $1', [hotel]);
    assert.equal((await app.ask(null, 'GET', `/public/photos/${photoId}/400`)).statusCode, 404);
    await app.sql('UPDATE properties SET is_active = true WHERE id = $1', [hotel]);
  });

  test('A18 closes dates before go-live, then returns closed dates, min stay and 3.8 lowest prices', async () => {
    // Before go-live, all dates are closed.
    const closed = await app.ask(null, 'GET', '/public/calendar?from=2027-03-01&months=1');
    assert.equal(closed.statusCode, 200, closed.body);
    assert.equal(closed.json().days.length, 31);
    assert.ok(
      closed
        .json()
        .days.every(
          (day: { sold_out: boolean; lowest_price_idr: number | null }) =>
            day.sold_out && day.lowest_price_idr === null,
        ),
    );

    // Open the hotel for bookings.
    await app.sql('UPDATE properties SET onboarding_completed_at = NOW() WHERE id = $1', [hotel]);

    // Set min_nights = 2 on 12 March, weekend +20% on Saturday (weekday 6 -> 13 March), and close 19 March.
    assert.equal(
      (
        await app.ask('owner', 'PUT', '/admin/rate-grid', {
          room_ids: [roomId],
          from: '2027-03-12',
          to: '2027-03-12',
          min_nights: 2,
        })
      ).statusCode,
      200,
    );
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      weekday,
      adjustment_type: weekday === 6 ? 'percent' : 'none',
      adjustment_value: weekday === 6 ? 20 : 0,
      arrival_allowed: true,
    }));
    assert.equal((await app.ask('owner', 'PUT', '/admin/weekday-rules', { room_ids: [roomId], days })).statusCode, 200);
    assert.equal(
      (
        await app.ask('owner', 'POST', '/admin/blocks', {
          room_id: roomId,
          from: '2027-03-19',
          to: '2027-03-20',
          block_type: 'closed',
        })
      ).statusCode,
      201,
    );

    const open = await app.ask(null, 'GET', '/public/calendar?from=2027-03-01&months=2');
    assert.equal(open.statusCode, 200, open.body);
    assert.equal(open.json().days.length, 61);
    const byDate = new Map<string, CalendarDay>((open.json().days as CalendarDay[]).map((day) => [day.date, day]));
    // Default tax is 10% service + 10% compounding tax = 1.21x.
    assert.deepEqual(byDate.get('2027-03-12'), {
      date: '2027-03-12',
      can_arrive: true,
      can_depart: true,
      min_nights: 2,
      sold_out: false,
      lowest_price_idr: 1_210_000,
    });
    // Saturday 13 March: 1,000,000 * 1.20 * 1.21 = 1,452,000.
    assert.equal(byDate.get('2027-03-13')?.lowest_price_idr, 1_452_000);
    // Closed 19 March: sold out with no price, but departure on 19 March is still permitted.
    assert.deepEqual(byDate.get('2027-03-19'), {
      date: '2027-03-19',
      can_arrive: false,
      can_depart: true,
      min_nights: null,
      sold_out: true,
      lowest_price_idr: null,
    });

    // Filtering by another hotel's room on a live second hotel returns sold out (hotel separation 24.2).
    await app.sql('UPDATE properties SET onboarding_completed_at = NOW()', [], app.b.accountId);
    const other = await app.ask(
      null,
      'GET',
      `/public/calendar?from=2027-03-01&months=1&offer_id=room:${roomId}`,
      undefined,
      'hotel-b',
    );
    assert.equal(other.statusCode, 200);
    assert.ok(other.json().days.every((day: { sold_out: boolean }) => day.sold_out));

    // Invalid params return 400 VALIDATION_FAILED.
    assert.equal((await app.ask(null, 'GET', '/public/calendar?from=bad')).statusCode, 400);
    assert.equal((await app.ask(null, 'GET', '/public/calendar?from=2027-03-01&months=4')).statusCode, 400);
    assert.equal((await app.ask(null, 'GET', '/public/calendar?from=2027-03-01&offer_id=bad')).statusCode, 400);
  });
});
