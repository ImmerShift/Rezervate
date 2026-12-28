import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ROLES, type Role } from '@rezervate/domain';
import { startTestServer } from '../testing.ts';

const TODAY = new Date('2027-03-01T02:00:00Z');
const march = (day: number) => `2027-03-${String(day).padStart(2, '0')}`;

describe('rooms and closed dates', () => {
  let t: Awaited<ReturnType<typeof startTestServer>>;
  before(async () => {
    t = await startTestServer(() => TODAY);
  });
  after(() => t.stop());

  const type = (values: object) => ({
    property_id: t.a.propertyId,
    code: 'GARDEN',
    name: 'Garden Villa',
    inventory_mode: 'pooled',
    bedrooms: 1,
    bathrooms: 1.5,
    guests_included: 2,
    max_guests: 3,
    base_rate_idr: 1_100_000,
    ...values,
  });
  const list = async (role: Role = 'owner') => (await t.ask(role, 'GET', '/admin/room-types')).json().items;
  const typeOf = async (code: string) => (await list()).find((item: { code: string }) => item.code === code);
  const roomOf = async (code: string) =>
    (await list())
      .flatMap((item: { rooms: { code: string }[] }) => item.rooms)
      .find((room: { code: string }) => room.code === code);
  const addType = (values: object) => t.ask('owner', 'POST', '/admin/room-types', type(values));
  const addRoom = async (typeCode: string, code: string) =>
    t.ask('owner', 'POST', '/admin/rooms', { room_type_id: (await typeOf(typeCode)).id, code, name: code });
  const change = async (path: string, code: string, values: object) => {
    const row = path === 'rooms' ? await roomOf(code) : await typeOf(code);
    return t.ask('owner', 'PATCH', `/admin/${path}/${row.id}`, { version: row.version, ...values });
  };
  const close = async (code: string, from: string, to: string, role: Role = 'owner') =>
    t.ask(role, 'POST', '/admin/blocks', { room_id: (await roomOf(code)).id, from, to, block_type: 'closed' });
  /** A booking of a later build file takes nights like this. */
  const book = async (code: string, night: string) => {
    const [seededItem] = await t.sql('SELECT id FROM reservation_items LIMIT 1');
    return t.sql(
      `INSERT INTO unit_nights (account_id, unit_id, night_date, kind, reservation_item_id)
       VALUES ($1, $2, $3, 'confirmed', $4)`,
      [t.a.accountId, (await roomOf(code)).id, night, Number(seededItem.id)],
    );
  };

  test('T-129 6.2.3 6.2.4 6.2.5 saves types and rooms, and refuses a used code and a second unique room', async () => {
    assert.equal((await addType({})).statusCode, 201);
    assert.equal((await addType({ code: 'POOL', name: 'Pool Suite', inventory_mode: 'unique' })).statusCode, 201);
    assert.equal((await addType({})).json().code, 'CODE_IN_USE');
    for (const code of ['GV1', 'GV2', 'GV3']) assert.equal((await addRoom('GARDEN', code)).statusCode, 201);
    assert.equal((await addRoom('POOL', 'PS1')).statusCode, 201);
    assert.equal((await addRoom('POOL', 'PS2')).json().code, 'UNIQUE_TYPE_HAS_ROOM');
    assert.equal((await addRoom('GARDEN', 'GV1')).json().code, 'CODE_IN_USE');

    assert.equal((await change('room-types', 'GARDEN', { max_guests: 4 })).statusCode, 200);
    const garden = await typeOf('GARDEN');
    assert.equal(garden.max_guests, 4);
    assert.equal(garden.rooms.length, 3);
    assert.equal(garden.bathrooms, 1.5);
  });

  test('T-130 6.1.7 6.2.6 6.2.7 6.2.8 names each field that is not valid', async () => {
    const fields = async (values: object) => (await addType({ code: 'BAD', ...values })).json().details.fields;
    assert.deepEqual(await fields({ max_guests: 31 }), ['max_guests']);
    assert.deepEqual(await fields({ guests_included: 4 }), ['guests_included']);
    assert.deepEqual(await fields({ base_rate_idr: 5000 }), ['base_rate_idr']);
    assert.deepEqual(await fields({ base_rate_idr: 1_100_000.5 }), ['base_rate_idr']);
    const prices = await change('rooms', 'GV1', { floor_rate_idr: 900_000, ceiling_rate_idr: 800_000 });
    assert.deepEqual(prices.json().details.fields, ['ceiling_rate_idr']);
  });

  test('T-127 6.1.3 6.1.4 refuses the second save of 2 people, and records the old and new value', async () => {
    const { id, version } = await typeOf('GARDEN');
    const save = (name: string) => t.ask('owner', 'PATCH', `/admin/room-types/${id}`, { version, name });
    assert.equal((await save('Garden Villa A')).statusCode, 200);
    assert.equal((await save('Garden Villa B')).json().code, 'VERSION_CONFLICT');
    const [log] = await t.sql(
      `SELECT metadata_redacted AS changed FROM activity_logs WHERE action = 'room_type.changed' ORDER BY id DESC`,
    );
    assert.deepEqual(log.changed.name, { old: 'Garden Villa', new: 'Garden Villa A' });
  });

  test('T-138 T-148 6.5.1 to 6.5.7 closes and opens dates, and names the first taken date', async () => {
    await book('GV2', march(12));
    const taken = await close('GV2', march(10), march(15));
    assert.equal(taken.statusCode, 409);
    assert.deepEqual(taken.json(), { code: 'ROOM_TAKEN', details: { date: march(12) } });
    // A refused entry leaves nothing behind. The test business starts with 1 entry of its own.
    const entries = async () => {
      const gv2 = (await roomOf('GV2')).id;
      const { items } = (await t.ask('owner', 'GET', '/admin/blocks')).json();
      return items.filter((item: { room_id: number }) => item.room_id === gv2);
    };
    assert.equal((await entries()).length, 0);

    assert.deepEqual((await close('GV2', '2027-02-28', march(2))).json().details.fields, ['from']);
    assert.deepEqual((await close('GV2', march(20), '2028-04-01')).json().details.fields, ['to']);
    assert.deepEqual((await close('GV2', march(5), march(5))).json().details.fields, ['to']);

    const made = await close('GV2', march(1), march(5), 'reservations');
    assert.equal(made.statusCode, 201);
    assert.equal((await entries())[0].to, march(5));
    assert.equal((await t.ask('reservations', 'DELETE', `/admin/blocks/${made.json().id}`)).statusCode, 200);
    assert.equal((await t.ask('owner', 'DELETE', `/admin/blocks/${made.json().id}`)).statusCode, 404);
    assert.equal((await close('GV2', march(1), march(5))).statusCode, 201);
  });

  test('T-131 6.2.9 6.2.10 6.2.11 keeps a booked room and its type on sale', async () => {
    assert.equal((await change('rooms', 'GV2', { bookable_online: false })).statusCode, 200);
    const off = await change('rooms', 'GV2', { is_active: false });
    // The closed dates from 1 March are the first use.
    assert.deepEqual(off.json(), { code: 'ROOM_IN_USE', details: { date: march(1) } });
    const mode = await change('room-types', 'GARDEN', { inventory_mode: 'unique' });
    assert.equal(mode.json().code, 'UNIQUE_TYPE_HAS_ROOM');
    const hidden = await change('room-types', 'GARDEN', { is_active: false });
    assert.deepEqual(hidden.json(), { code: 'TYPE_IN_USE', details: { date: march(12) } });
    assert.equal((await change('rooms', 'GV3', { is_active: false })).statusCode, 200);
    assert.equal((await change('rooms', 'GV3', { is_active: true })).statusCode, 200);

    // Switching off a room type hides its rooms from closed dates even when the child room stays active.
    assert.equal((await change('room-types', 'POOL', { is_active: false })).statusCode, 200);
    const ps1 = await roomOf('PS1');
    const blockRooms = (await t.ask('owner', 'GET', '/admin/blocks')).json().rooms;
    assert.ok(!blockRooms.some((room: { id: number }) => room.id === ps1.id));
    assert.equal((await close('PS1', march(20), march(21))).statusCode, 404);
    assert.equal((await change('room-types', 'POOL', { is_active: true })).statusCode, 200);
  });

  test('T-151 T-152 6.2.13 to 6.2.18 a villa closes with its rooms', async () => {
    await addType({ code: 'WHOLE', name: 'Whole villa', inventory_mode: 'unique' });
    await addRoom('WHOLE', 'VILLA');
    const villa = await roomOf('VILLA');
    const parts = async (codes: string[]) => {
      const part_ids = [];
      for (const code of codes) part_ids.push((await roomOf(code)).id);
      return t.ask('owner', 'PUT', `/admin/rooms/${villa.id}/links`, { part_ids });
    };
    assert.equal((await parts(['GV1', 'GV3'])).statusCode, 200);
    assert.equal((await roomOf('VILLA')).part_ids.length, 2);
    assert.equal((await parts(['VILLA'])).statusCode, 400);

    assert.equal((await close('GV1', march(20), march(23))).statusCode, 201);
    const whole = await close('VILLA', march(21), march(22));
    assert.deepEqual(whole.json(), { code: 'ROOM_TAKEN', details: { date: march(21) } });
    assert.equal((await parts([])).statusCode, 200);
    assert.equal((await close('VILLA', march(21), march(22))).statusCode, 201);
    assert.deepEqual((await parts(['GV1'])).json(), { code: 'LINK_CLASH', details: { date: march(21) } });
  });

  test('6.1.3 6.2.13 the rooms inside save with the room, and a refused save changes nothing', async () => {
    const save = async (values: object) => {
      const villa = await roomOf('VILLA');
      const body = { version: villa.version, part_ids: [(await roomOf('GV3')).id], ...values };
      return t.ask('owner', 'PATCH', `/admin/rooms/${villa.id}`, body);
    };
    const before = (await roomOf('VILLA')).part_ids;
    assert.equal((await save({ version: 999 })).json().code, 'VERSION_CONFLICT');
    assert.equal((await save({ code: 'GV1' })).json().code, 'CODE_IN_USE');
    assert.deepEqual((await roomOf('VILLA')).part_ids, before);
    assert.equal((await save({})).statusCode, 200);
    assert.deepEqual((await roomOf('VILLA')).part_ids, [(await roomOf('GV3')).id]);
  });

  test('6.2.13 opening dates waits for a change of the rooms inside', async () => {
    const made = await close('GV2', march(27), march(28));
    assert.equal(made.statusCode, 201, made.body);
    // A change of the rooms inside holds the lock of the hotel while it copies nights.
    const other = await t.database.migrator.connect();
    let done = false;
    try {
      await other.query('BEGIN');
      await other.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(t.a.accountId)]);
      await other.query('SELECT 1 FROM properties WHERE id = $1 FOR NO KEY UPDATE', [t.a.propertyId]);
      const opening = t.ask('owner', 'DELETE', `/admin/blocks/${made.json().id}`).then((answer) => {
        done = true;
        return answer;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      assert.equal(done, false);
      await other.query('COMMIT');
      assert.equal((await opening).statusCode, 200);
    } finally {
      other.release();
    }
  });

  test('26.1.3 6.1.1 6.1.2 each request refuses each other role and a person with no sign in', async () => {
    const changers: Role[] = ['owner', 'manager'];
    const desk: Role[] = ['owner', 'manager', 'reservations'];
    const office: Role[] = ['owner', 'manager', 'reservations', 'accountant', 'marketing'];
    const requests = [
      { method: 'GET', url: '/admin/room-types', may: office },
      { method: 'POST', url: '/admin/room-types', may: changers },
      { method: 'PATCH', url: '/admin/room-types/999999', may: changers },
      { method: 'POST', url: '/admin/rooms', may: changers },
      { method: 'PATCH', url: '/admin/rooms/999999', may: changers },
      { method: 'PUT', url: '/admin/rooms/999999/links', may: changers },
      { method: 'GET', url: '/admin/blocks', may: office },
      { method: 'POST', url: '/admin/blocks', may: desk },
      { method: 'DELETE', url: '/admin/blocks/999999', may: desk },
    ] as const;
    for (const { method, url, may } of requests) {
      const at = `${method} ${url}`;
      const body = method === 'GET' || method === 'DELETE' ? undefined : {};
      assert.equal((await t.ask(null, method, url, body)).statusCode, 401, at);
      for (const role of ROLES) {
        const status = (await t.ask(role, method, url, body)).statusCode;
        if (may.includes(role)) assert.ok(status !== 401 && status !== 403, `${at} ${role}`);
        else assert.equal(status, 403, `${at} ${role}`);
      }
      // A session of this business does nothing at the address of a different business.
      assert.equal((await t.ask('owner', method, url, body, 'hotel-b')).statusCode, 401, at);
    }
  });

  test('24.2.4 no request reads or changes a room of a different business', async () => {
    const theirs = async (table: string) =>
      Number((await t.sql(`SELECT id FROM ${table} ORDER BY id LIMIT 1`, [], t.b.accountId))[0].id);
    const [typeId, roomId, blockId] = [await theirs('unit_types'), await theirs('units'), await theirs('blocks')];
    const status = async (method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, body?: object) =>
      (await t.ask('owner', method, url, body)).statusCode;

    assert.ok(!(await list()).some((item: { id: number }) => item.id === typeId));
    assert.equal(await status('POST', '/admin/room-types', type({ property_id: t.b.propertyId, code: 'THEIRS' })), 404);
    assert.equal(await status('PATCH', `/admin/room-types/${typeId}`, { version: 1, name: 'Mine' }), 404);
    assert.equal(await status('POST', '/admin/rooms', { room_type_id: typeId, code: 'X', name: 'X' }), 404);
    assert.equal(await status('PATCH', `/admin/rooms/${roomId}`, { version: 1, name: 'Mine' }), 404);
    assert.equal(await status('PUT', `/admin/rooms/${roomId}/links`, { part_ids: [] }), 404);
    const mine = (await roomOf('VILLA')).id;
    assert.equal(await status('PUT', `/admin/rooms/${mine}/links`, { part_ids: [roomId] }), 400);
    const entry = { room_id: roomId, from: march(2), to: march(3), block_type: 'closed' };
    assert.equal(await status('POST', '/admin/blocks', entry), 404);
    assert.equal(await status('DELETE', `/admin/blocks/${blockId}`), 404);
  });
});
