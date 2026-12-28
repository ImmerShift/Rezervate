// Prices for dates (6.4): the rate grid, seasons and weekday rules against a real database.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { startTestServer } from '../testing.ts';

// 1 February 2027, 08:00 in Bali.
const NOW = new Date('2027-02-01T00:00:00Z');

describe('prices for dates', () => {
  let app: Awaited<ReturnType<typeof startTestServer>>;
  let hotel: number;
  let rooms: number[];

  before(async () => {
    app = await startTestServer(() => NOW);
    hotel = Number((await app.sql('SELECT id FROM properties'))[0].id);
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
    rooms = [];
    for (const code of ['GV1', 'GV2', 'GV3']) {
      const room = await app.ask('owner', 'POST', '/admin/rooms', {
        room_type_id: type.json().id,
        code,
        name: code,
      });
      rooms.push(room.json().id);
    }
  });
  after(() => app.stop());

  const grid = async (from: string, days = 14) => {
    const answer = await app.ask('reservations', 'GET', `/admin/rate-grid?from=${from}&days=${days}`);
    assert.equal(answer.statusCode, 200, answer.body);
    return answer.json();
  };
  const nightOf = (loaded: Awaited<ReturnType<typeof grid>>, roomId: number, date: string) =>
    loaded.rooms
      .find((room: { id: number }) => room.id === roomId)
      .nights.find((night: { date: string }) => night.date === date);
  const change = (body: object, role: 'owner' | 'manager' = 'owner') => app.ask(role, 'PUT', '/admin/rate-grid', body);
  const season = (values: object) =>
    app.ask('manager', 'POST', '/admin/seasons', {
      name: 'High',
      start_date: '2027-07-01',
      end_date: '2027-07-31',
      rates: rooms.map((room_id) => ({ room_id, price_idr: 2_000_000 })),
      ...values,
    });

  it('T-135 6.4.4 to 6.4.8 changes only the Fridays and only the fields that are set, and no past night', async () => {
    const first = await change({ room_ids: rooms, from: '2027-04-01', to: '2027-04-30', min_nights: 2 });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().nights_changed, 90);
    const fridays = await change({
      room_ids: rooms,
      from: '2027-04-01',
      to: '2027-04-30',
      weekdays: [5],
      price_idr: 1_500_000,
    });
    assert.equal(fridays.json().nights_changed, 15);
    const loaded = await grid('2027-04-01', 7);
    const friday = nightOf(loaded, rooms[0] as number, '2027-04-02');
    assert.deepEqual([friday.price_idr, friday.source, friday.min_nights], [1_500_000, 'date', 2]);
    const thursday = nightOf(loaded, rooms[0] as number, '2027-04-01');
    assert.deepEqual([thursday.price_idr, thursday.source, thursday.min_nights], [1_000_000, 'base', 2]);

    const past = await change({ room_ids: rooms, from: '2027-01-31', to: '2027-02-02', stop_sell: true });
    assert.equal(past.statusCode, 400);
    assert.deepEqual(past.json().details.fields, ['from']);
    assert.equal(nightOf(await grid('2027-02-01', 7), rooms[0] as number, '2027-02-01').stop_sell, false);
  });

  it('T-145 6.4.15 6.4.16 removes date prices so the base price returns, and refuses 367 nights', async () => {
    const range = { room_ids: [rooms[0]], from: '2027-05-01', to: '2027-05-10' };
    await change({ ...range, price_idr: 3_000_000 });
    assert.equal(nightOf(await grid('2027-05-01'), rooms[0] as number, '2027-05-10').price_idr, 3_000_000);
    const removed = await change({ ...range, clear: ['price_idr'] });
    assert.equal(removed.json().nights_changed, 10);
    const night = nightOf(await grid('2027-05-01'), rooms[0] as number, '2027-05-10');
    assert.deepEqual([night.price_idr, night.source], [1_000_000, 'base']);

    const long = await change({ ...range, to: '2028-05-02', stop_sell: true });
    assert.equal(long.statusCode, 400);
    const longest = await change({ ...range, to: '2028-04-30', stop_sell: false });
    assert.equal(longest.json().nights_changed, 366);
    assert.equal((await change(range)).statusCode, 400, 'a change needs a value');
    assert.equal((await change({ ...range, price_idr: 2_000_000, clear: ['price_idr'] })).statusCode, 400);
    assert.equal((await change({ ...range, price_idr: 5000 })).statusCode, 400);
  });

  it('T-146 6.4.18 refuses a change over a night that a different person changed, and names the night', async () => {
    const mine = await grid('2027-06-01');
    const theirs = await grid('2027-06-01');
    const range = { room_ids: [rooms[0]], from: '2027-06-01', to: '2027-06-05' };
    const saved = await change({ ...range, from: '2027-06-03', price_idr: 1_100_000, loaded_at: theirs.loaded_at });
    assert.equal(saved.statusCode, 200, saved.body);
    const late = await change({ ...range, price_idr: 1_200_000, loaded_at: mine.loaded_at }, 'manager');
    assert.equal(late.statusCode, 409);
    assert.deepEqual(late.json(), { code: 'VERSION_CONFLICT', details: { date: '2027-06-03' } });
    assert.equal(nightOf(await grid('2027-06-01'), rooms[0] as number, '2027-06-01').source, 'base');
    // After a new load the change goes through, also a removed value counts as a change.
    const fresh = await grid('2027-06-01');
    await change({ ...range, clear: ['price_idr'] });
    const again = await change({ ...range, price_idr: 1_200_000, loaded_at: fresh.loaded_at });
    assert.equal(again.statusCode, 409);
  });

  it('T-136 6.4.9 to 6.4.12 the later season wins, and the copy adds 10 percent', async () => {
    const first = await season({ name: 'High' });
    assert.equal(first.statusCode, 201, first.body);
    const second = await season({
      name: 'Peak',
      start_date: '2027-07-15',
      end_date: '2027-07-20',
      rates: [{ room_id: rooms[0], price_idr: 2_500_000, min_nights: 3 }],
    });
    assert.equal(second.statusCode, 201, second.body);
    const night = nightOf(await grid('2027-07-15', 7), rooms[0] as number, '2027-07-15');
    assert.deepEqual(
      [night.price_idr, night.source, night.season_name, night.min_nights],
      [2_500_000, 'season', 'Peak', 3],
    );
    const copy = { property_id: hotel, from_year: 2027, to_year: 2028, price_change_percent: 10 };
    const copied = await app.ask('owner', 'POST', '/admin/seasons/copy', copy);
    // The seeded business has 1 season in 2030 only.
    assert.deepEqual(copied.json(), { seasons_created: 2 });
    const next = nightOf(await grid('2028-07-15', 7), rooms[0] as number, '2028-07-15');
    assert.deepEqual([next.price_idr, next.season_name], [2_750_000, 'Peak']);

    // T-147 6.4.22
    const again = await app.ask('owner', 'POST', '/admin/seasons/copy', copy);
    assert.equal(again.statusCode, 409);
    assert.equal(again.json().code, 'SEASON_EXISTS');
  });

  it('T-147 6.4.19 to 6.4.21 refuses wrong dates and priority, and a price of 0 uses the base price', async () => {
    const wrong = await season({ start_date: '2027-08-02', end_date: '2027-08-01' });
    assert.deepEqual(wrong.json().details.fields, ['end_date']);
    assert.deepEqual((await season({ priority: 1001 })).json().details.fields, ['priority']);
    const free = await season({
      name: 'August',
      start_date: '2027-08-01',
      end_date: '2027-08-31',
      rates: [{ room_id: rooms[0], price_idr: 0 }],
    });
    const night = nightOf(await grid('2027-08-01'), rooms[0] as number, '2027-08-01');
    assert.deepEqual([night.price_idr, night.source], [1_000_000, 'base']);
    const list = (await app.ask('accountant', 'GET', '/admin/seasons')).json();
    const made = list.items.find((item: { id: number }) => item.id === free.json().id);
    assert.equal(made.priority, 10);
    // A replace keeps the number and takes the new rates.
    const replaced = await season({
      id: free.json().id,
      version: 1,
      name: 'August 2',
      rates: [{ room_id: rooms[1], price_idr: 20_000 }],
    });
    assert.equal(replaced.statusCode, 200, replaced.body);
    // 6.1.3: a person with the old form cannot write over that change.
    const late = await season({ id: free.json().id, version: 1 });
    assert.equal(late.json().code, 'VERSION_CONFLICT', late.body);
    // A price typed as 400 for 400,000 does not save.
    const tiny = await season({ rates: [{ room_id: rooms[0], price_idr: 400 }] });
    assert.deepEqual(tiny.json().details.fields, ['rates']);
    assert.equal((await app.ask('owner', 'DELETE', `/admin/seasons/${free.json().id}`)).statusCode, 200);
    assert.equal((await app.ask('owner', 'DELETE', `/admin/seasons/${free.json().id}`)).statusCode, 404);
  });

  it('T-137 T-143 6.4.13 6.4.14 a weekday rule changes the price and stops an arrival', async () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      weekday,
      adjustment_type: weekday === 6 ? 'percent' : 'none',
      adjustment_value: weekday === 6 ? 10 : 0,
      arrival_allowed: weekday !== 7,
    }));
    const saved = await app.ask('owner', 'PUT', '/admin/weekday-rules', { room_ids: [rooms[2]], days });
    assert.equal(saved.statusCode, 200, saved.body);
    const loaded = await grid('2027-09-04', 7);
    assert.equal(nightOf(loaded, rooms[2] as number, '2027-09-04').price_idr, 1_100_000);
    assert.equal(nightOf(loaded, rooms[2] as number, '2027-09-05').closed_to_arrival, true);
    const rules = (await app.ask('marketing', 'GET', '/admin/weekday-rules')).json();
    const saturday = rules.rooms.find((room: { id: number }) => room.id === rooms[2]).days[5];
    assert.equal(saturday.sample_price_idr, 1_100_000);
    const six = await app.ask('owner', 'PUT', '/admin/weekday-rules', { room_ids: [rooms[2]], days: days.slice(1) });
    assert.equal(six.statusCode, 400);

    // 6.1.3: a second person with an older form is refused.
    const save = (body: object) =>
      app.ask('manager', 'PUT', '/admin/weekday-rules', { room_ids: [rooms[2]], days, ...body });
    assert.equal((await save({ loaded_at: rules.loaded_at })).statusCode, 200);
    assert.equal((await save({ loaded_at: rules.loaded_at })).json().code, 'VERSION_CONFLICT');
    // A night cannot fall to almost nothing.
    const free = days.map((day) => ({ ...day, adjustment_type: 'fixed_idr', adjustment_value: -999_999_000 }));
    assert.deepEqual((await save({ days: free })).json().details.fields, ['days']);
    // A date far outside the years of a booking is refused, not an error of the server.
    assert.equal((await app.ask('owner', 'GET', '/admin/rate-grid?from=9999-12-31')).statusCode, 400);
  });

  it('6.4.1 shows the closed dates of a room with the reason', async () => {
    const closed = await app.ask('reservations', 'POST', '/admin/blocks', {
      room_id: rooms[1],
      from: '2027-03-05',
      to: '2027-03-07',
      block_type: 'maintenance',
    });
    assert.equal(closed.statusCode, 201, closed.body);
    const loaded = await grid('2027-03-05', 7);
    const night = nightOf(loaded, rooms[1] as number, '2027-03-06');
    assert.deepEqual([night.used_by, night.reason], ['block', 'maintenance']);
    assert.equal(nightOf(loaded, rooms[1] as number, '2027-03-07').used_by, null);
  });

  it('26.1 only the owner and manager change prices', async () => {
    for (const role of ['reservations', 'accountant', 'marketing', 'housekeeping'] as const) {
      for (const [method, url] of [
        ['PUT', '/admin/rate-grid'],
        ['POST', '/admin/seasons'],
        ['POST', '/admin/seasons/copy'],
        ['DELETE', '/admin/seasons/1'],
        ['PUT', '/admin/weekday-rules'],
      ] as const) {
        assert.equal((await app.ask(role, method, url, {})).statusCode, 403, `${role} ${method} ${url}`);
      }
    }
    assert.equal((await app.ask(null, 'GET', '/admin/rate-grid')).statusCode, 401);
  });

  it('24.2.4 refuses a room, season or hotel of a different business', async () => {
    const [theirRoom] = await app.sql("SELECT id, property_id FROM units WHERE code = 'V'", [], app.b.accountId);
    const [theirSeason] = await app.sql('SELECT id FROM seasons', [], app.b.accountId);
    const roomId = Number(theirRoom.id);
    const range = { from: '2027-04-01', to: '2027-04-02', price_idr: 20_000 };
    assert.equal((await change({ room_ids: [roomId], ...range })).statusCode, 404);
    assert.equal((await change({ room_ids: [rooms[0], roomId], ...range })).statusCode, 404);
    assert.equal((await season({ rates: [{ room_id: roomId, price_idr: 20_000 }] })).statusCode, 404);
    assert.equal((await season({ id: Number(theirSeason.id), version: 1 })).statusCode, 404);
    assert.equal((await app.ask('owner', 'DELETE', `/admin/seasons/${theirSeason.id}`)).statusCode, 404);
    const copy = await app.ask('owner', 'POST', '/admin/seasons/copy', {
      property_id: Number(theirRoom.property_id),
      from_year: 2030,
      to_year: 2031,
    });
    assert.equal(copy.statusCode, 404);
  });

  it('keeps negative-percent copied season rates editable, handles switched-off rooms and ranks villa bookings over blocks', async () => {
    const low = await season({
      name: 'Low',
      start_date: '2029-06-01',
      end_date: '2029-06-10',
      rates: [
        { room_id: rooms[0], price_idr: 15_000 },
        { room_id: rooms[1], price_idr: 20_000 },
      ],
    });
    assert.equal(low.statusCode, 201, low.body);
    // Copying with -50% must floor at Rp 10,000 so copied rates stay editable and never become 0.
    const copied = await app.ask('owner', 'POST', '/admin/seasons/copy', {
      property_id: hotel,
      from_year: 2029,
      to_year: 2030,
      price_change_percent: -50,
    });
    assert.equal(copied.statusCode, 200, copied.body);
    const list = (await app.ask('owner', 'GET', '/admin/seasons')).json().items;
    const nextLow = list.find(
      (item: { name: string; start_date: string }) => item.name === 'Low' && item.start_date.startsWith('2030-'),
    );
    assert.equal(nextLow.rates.find((rate: { room_id: number }) => rate.room_id === rooms[0]).price_idr, 10_000);

    // Editing a season still works when one of its rooms was switched off.
    await app.sql('UPDATE units SET is_active = false WHERE id = $1', [rooms[1]]);
    const edited = await season({
      id: low.json().id,
      version: 1,
      name: 'Low edited',
      start_date: '2029-06-01',
      end_date: '2029-06-10',
      rates: [
        { room_id: rooms[0], price_idr: 16_000 },
        { room_id: rooms[1], price_idr: 20_000 },
      ],
    });
    assert.equal(edited.statusCode, 200, edited.body);
    await app.sql('UPDATE units SET is_active = true WHERE id = $1', [rooms[1]]);

    // A linked villa with both a confirmed booking and a maintenance block on 1 night shows 'booking'.
    const block = await app.ask('owner', 'POST', '/admin/blocks', {
      room_id: rooms[1],
      from: '2027-10-10',
      to: '2027-10-11',
      block_type: 'maintenance',
    });
    assert.equal(block.statusCode, 201);
    const [seededItem] = await app.sql('SELECT id FROM reservation_items LIMIT 1');
    await app.sql(
      `INSERT INTO unit_nights (account_id, unit_id, night_date, kind, block_id, linked_unit_id, reservation_item_id)
       VALUES ($1, $2, '2027-10-10', 'confirmed', NULL, $3, $6), ($1, $2, '2027-10-10', 'block', $4, $5, NULL)`,
      [app.a.accountId, rooms[0], rooms[2], block.json().id, rooms[1], Number(seededItem.id)],
    );
    assert.equal(nightOf(await grid('2027-10-10', 7), rooms[0] as number, '2027-10-10').used_by, 'booking');
    await app.sql(`DELETE FROM unit_nights WHERE unit_id = $1 AND night_date = '2027-10-10'`, [rooms[0]]);

    // A room whose room type is switched off disappears from the rate grid.
    const [type] = await app.sql('SELECT unit_type_id FROM units WHERE id = $1', [rooms[0]]);
    await app.sql('UPDATE unit_types SET is_active = false WHERE id = $1', [type.unit_type_id]);
    assert.ok(!(await grid('2027-10-10', 7)).rooms.some((room: { id: number }) => rooms.includes(room.id)));
    await app.sql('UPDATE unit_types SET is_active = true WHERE id = $1', [type.unit_type_id]);
  });
});
