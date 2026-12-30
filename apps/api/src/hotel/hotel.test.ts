import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createTestDatabase, readKeys, withAccount } from '@rezervate/db';
import { ROLES, type Role } from '@rezervate/domain';
import { SiteScanError } from '@rezervate/integrations';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { buildServer } from '../server.ts';
import { COOKIE, startSession } from '../staff/sessions.ts';

describe('hotel setup', () => {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let server: ReturnType<typeof buildServer>;
  let account = 0;
  let other = 0;
  let hotel = 0;
  let otherHotel = 0;
  const ids: Partial<Record<Role, number>> = {};
  const cookies: Partial<Record<Role, string>> = {};

  async function sql(statement: string, values: unknown[] = [], business = account) {
    const client = await database.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(business)]);
      const result = await client.query(statement, values);
      await client.query('COMMIT');
      return result.rows;
    } finally {
      client.release();
    }
  }

  before(async () => {
    database = await createTestDatabase();
    ({ accountId: account, propertyId: hotel } = await database.addBusiness('hotel-a', null, {
      withSampleBooking: false,
    }));
    ({ accountId: other, propertyId: otherHotel } = await database.addBusiness('hotel-b'));
    // The test business starts with 1 photo, rule, plan and version of the house rules. This test starts
    // before those setup steps are done.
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
      'rate_plan_date_overrides',
      'unit_rate_plans',
      'rate_plans',
      'policies',
      'house_rules',
    ]) {
      await sql(`DELETE FROM ${table} WHERE account_id = $1`, [account]);
    }
    for (const role of ROLES) {
      const [row] = await sql(
        `INSERT INTO users (account_id, name, email, role, password_hash, email_2fa_enabled_at)
         VALUES ($1, $2, $3, $2, 'none', NOW()) RETURNING id`,
        [account, role, `${role}@example.test`],
      );
      const userId = Number(row.id);
      ids[role] = userId;
      const value = await withAccount(database.pool, account, (tx) =>
        startSession(tx, {
          accountId: account,
          userId,
          passwordHash: 'none',
          complete: true,
          ipAddress: null,
          userAgent: 'test',
          now: new Date(),
        }),
      );
      cookies[role] = `${COOKIE}=${value}`;
    }
    server = buildServer({
      version: 'test',
      checks: [],
      staff: {
        pool: database.pool,
        redis,
        baseDomain: 'rezervate.test',
        webUrl: 'https://rezervate.test',
        keys: readKeys(`1:${randomBytes(32).toString('base64')}`),
        send: async () => {},
        points: async (name) => name !== 'not-pointed.example',
        scan: async (url) => {
          if (url.startsWith('parked')) throw new SiteScanError('parked');
          return { colors: ['#b47e35'], fonts: ['Figtree'], font: 'Poppins', logo: Buffer.from('logo') };
        },
      },
    });
    await server.ready();
  });
  after(async () => {
    await server.close();
    await database.drop();
    redis.disconnect();
  });

  function ask(
    role: Role | null,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    body?: object,
    host = 'hotel-a',
  ) {
    return server.inject({
      method,
      url,
      headers: {
        host: `${host}.rezervate.test`,
        ...(role ? { cookie: cookies[role] } : {}),
      },
      ...(body ? { payload: body } : {}),
    });
  }

  const version = async () => (await ask('owner', 'GET', '/admin/hotel')).json().hotel.version as number;
  const patch = async (values: object) =>
    ask('owner', 'PATCH', '/admin/hotel', { property_id: hotel, version: await version(), ...values });

  const REQUESTS = [
    { method: 'GET', url: '/admin/setup', may: ['owner', 'manager'] },
    { method: 'GET', url: '/admin/hotel', may: ['owner', 'manager'] },
    { method: 'PATCH', url: '/admin/hotel', may: ['owner'] },
    { method: 'POST', url: '/admin/hotels', may: ['owner'] },
    { method: 'POST', url: '/admin/setup/go-live', may: ['owner'] },
    { method: 'POST', url: '/admin/setup/close', may: ['owner'] },
    { method: 'GET', url: '/admin/settings', may: ['owner'] },
    { method: 'PATCH', url: '/admin/settings', may: ['owner'] },
    { method: 'PUT', url: '/admin/exchange-rates/AUD', may: ['owner'] },
    { method: 'POST', url: '/admin/look/scan', may: ['owner'] },
    { method: 'GET', url: '/admin/settings/guest-texts', may: ['owner'] },
    { method: 'PUT', url: '/admin/settings/guest-texts/terms', may: ['owner'] },
    { method: 'GET', url: '/admin/data-terms', may: ['owner'] },
    { method: 'POST', url: '/admin/data-terms/accept', may: ['owner'] },
  ] as const;

  test('26.1.3 7.1.3 7.1.4 7.2.4 each request refuses each other role and a person with no sign in', async () => {
    for (const { method, url, may } of REQUESTS) {
      const at = `${method} ${url}`;
      assert.equal((await ask(null, method, url, method === 'GET' ? undefined : {})).statusCode, 401, at);
      for (const role of ROLES) {
        const status = (await ask(role, method, url, method === 'GET' ? undefined : {})).statusCode;
        if ((may as readonly Role[]).includes(role)) assert.ok(status !== 401 && status !== 403, `${at} ${role}`);
        else assert.equal(status, 403, `${at} ${role}`);
      }
      // A session of this business does nothing at the address of a different business.
      assert.equal((await ask('owner', method, url, method === 'GET' ? undefined : {}, 'hotel-b')).statusCode, 401, at);
    }
  });

  test('7.1.2 7.1.5 7.5.14 24.1.1 24.1.2 24.1.3 24.1.7 a new hotel is closed, and the server names each open step', async () => {
    const list = (await ask('owner', 'GET', '/admin/setup')).json();
    assert.equal(list.items.length, 8);
    assert.equal(list.ready, false);
    assert.equal(list.live, false);
    assert.equal(list.booking_url, 'https://hotel-a.rezervate.test/');

    const early = await ask('owner', 'POST', '/admin/setup/go-live', {
      property_id: hotel,
      bookings_elsewhere_done: true,
    });
    assert.equal(early.json().code, 'SUPPORT_CONTACT_MISSING');
    await patch({ whatsapp: '0812 0000 0000', email: 'Hello@Example.test', address_line: 'Jalan Contoh 1' });
    const unsigned = await ask('owner', 'POST', '/admin/setup/go-live', {
      property_id: hotel,
      bookings_elsewhere_done: true,
    });
    assert.equal(unsigned.json().code, 'TERMS_NOT_ACCEPTED');
    assert.equal(list.terms_accepted, false);
    assert.equal((await ask('owner', 'GET', '/admin/me')).json().terms_due, true);
    assert.equal((await ask('manager', 'GET', '/admin/me')).json().terms_due, false);

    // Only the version that the owner read. 2 presses leave 1 record.
    const accept = (version: string) => ask('owner', 'POST', '/admin/data-terms/accept', { version, locale: 'en' });
    assert.equal((await accept('draft-0')).statusCode, 400);
    assert.equal((await accept('draft-1')).statusCode, 200);
    assert.equal((await accept('draft-1')).statusCode, 200);
    const terms = (await ask('owner', 'GET', '/admin/data-terms')).json();
    assert.equal(terms.accepted_now, true);
    assert.equal(terms.companies.length, 4);
    // 'example' is the older version that the test business starts with.
    assert.deepEqual(
      terms.accepted.map((row: { version: string }) => row.version),
      ['draft-1', 'example'],
    );
    assert.equal(terms.accepted[0].person, 'owner');
    assert.match(terms.accepted[0].text, /data controller[\s\S]*Cloudflare/);
    assert.equal((await ask('owner', 'GET', '/admin/me')).json().terms_due, false);
    const refused = await ask('owner', 'POST', '/admin/setup/go-live', {
      property_id: hotel,
      bookings_elsewhere_done: true,
    });
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.json().code, 'SETUP_INCOMPLETE');
    assert.deepEqual(refused.json().details.fields, [
      'tax',
      'rooms',
      'rates',
      'cancel_rule',
      'house_rules',
      'payment_keys',
      // The first owner of this business has no second code yet.
      'second_factor',
    ]);
    // 34.3.2: without the tick nothing happens.
    assert.equal((await ask('owner', 'POST', '/admin/setup/go-live', {})).statusCode, 400);
  });

  test('7.1.7 7.1.8 7.1.9 the owner closes online booking, and the guest sees the contact', async () => {
    const guest = async () => (await ask(null, 'GET', '/public/hotel')).json().hotel;
    assert.equal((await guest()).takes_bookings, false);
    const close = () => ask('owner', 'POST', '/admin/setup/close', { property_id: hotel });
    // A hotel that never opened cannot close.
    assert.equal((await close()).json().code, 'STATE_NOT_ALLOWED');

    await sql('UPDATE properties SET onboarding_completed_at = NOW()');
    assert.equal((await guest()).takes_bookings, true);
    assert.equal((await close()).statusCode, 200);
    assert.equal((await close()).statusCode, 409);
    const closed = await guest();
    assert.equal(closed.takes_bookings, false);
    assert.equal(closed.whatsapp, '+6281200000000');
    assert.equal(closed.email, 'hello@example.test');
    // A hotel of a different business cannot be closed.
    const theirs = await ask('owner', 'POST', '/admin/setup/close', { property_id: otherHotel });
    assert.equal(theirs.statusCode, 409);
  });

  test('7.2.3 7.2.7 a wrong value names its field and changes nothing', async () => {
    const before = (await ask('owner', 'GET', '/admin/hotel')).json().hotel;
    for (const [values, field] of [
      [{ check_out_time: '16:00' }, 'check_out_time'],
      [{ name: 'x' }, 'name'],
      [{ email: 'no' }, 'email'],
      [{ whatsapp: 'no' }, 'whatsapp'],
      [{ latitude: 91 }, 'latitude'],
      [{ lost_item_days: 29 }, 'lost_item_days'],
    ] as const) {
      const answer = await patch(values);
      assert.equal(answer.statusCode, 400, field);
      assert.deepEqual(answer.json().details.fields, [field]);
    }
    assert.deepEqual((await ask('owner', 'GET', '/admin/hotel')).json().hotel, before);
    // A form that names a hotel of a different business changes nothing.
    const theirs = await patch({ property_id: otherHotel, name: 'Not mine' });
    assert.equal(theirs.statusCode, 404);
  });

  test('7.2.8 7.2.9 7.2.10 a change keeps the old and the new value, and a second save loses', async () => {
    const start = (await ask('owner', 'GET', '/admin/hotel')).json().hotel;
    assert.equal(start.tips_on, false);
    assert.equal(start.lost_item_days, 90);
    const old = start.version;
    assert.equal(
      (await ask('owner', 'PATCH', '/admin/hotel', { property_id: hotel, version: old, tips_on: true })).statusCode,
      200,
    );
    const late = await ask('owner', 'PATCH', '/admin/hotel', { property_id: hotel, version: old, name: 'Late name' });
    assert.equal(late.json().code, 'VERSION_CONFLICT');
    const now = (await ask('manager', 'GET', '/admin/hotel')).json().hotel;
    assert.equal(now.tips_on, true);
    assert.equal(now.name, start.name);

    const [record] = await sql(
      `SELECT actor_user_id, metadata_redacted FROM activity_logs WHERE action = 'hotel.changed' ORDER BY id DESC`,
    );
    assert.equal(Number(record.actor_user_id), ids.owner);
    assert.deepEqual(record.metadata_redacted, { tips_on: { old: false, new: true } });
  });

  test('7.2.5 7.2.6 a second hotel starts closed, and the person can choose it', async () => {
    const add = { name: 'Second Villa', hotel_code: 'SV' };
    const made = await ask('owner', 'POST', '/admin/hotels', add);
    assert.equal(made.statusCode, 201);
    assert.equal((await ask('owner', 'POST', '/admin/hotels', add)).json().code, 'CODE_IN_USE');

    assert.equal((await ask('owner', 'PATCH', '/admin/me', { active_hotel_id: made.json().id })).statusCode, 200);
    const list = (await ask('owner', 'GET', '/admin/setup')).json();
    assert.equal(list.hotel.name, 'Second Villa');
    assert.equal(list.live, false);
    // The first hotel stays as it was.
    const [first] = await sql('SELECT name FROM properties WHERE id = $1', [hotel]);
    assert.notEqual(first.name, 'Second Villa');
    const [theirs] = await sql('SELECT count(*)::int AS n FROM properties', [], other);
    assert.equal(theirs.n, 1);
    assert.equal((await ask(null, 'GET', '/public/hotel?hotel=second-villa')).json().hotel.takes_bookings, false);
    assert.equal((await ask(null, 'GET', '/public/hotel?hotel=nothing')).statusCode, 404);
  });

  const money = async () => (await ask('owner', 'GET', '/admin/settings')).json();
  const saveMoney = async (values: object) =>
    ask('owner', 'PATCH', '/admin/settings', { version: (await money()).version, ...values });

  test('7.3.1 7.3.5 7.3.6 T-156 a wrong value names its field, and saving the tax ends the tax step', async () => {
    const step = async () =>
      (await ask('owner', 'GET', '/admin/setup')).json().items.find((item: { key: string }) => item.key === 'tax').done;
    assert.equal(await step(), false);
    for (const [values, field] of [
      [{ tax_percent: '31' }, 'tax_percent'],
      [{ service_charge_percent: '-1' }, 'service_charge_percent'],
      [{ rounding_step_idr: 2000 }, 'rounding_step_idr'],
      [{ free_child_max_age: 12 }, 'free_child_max_age'],
      [{ currencies: ['IDR'] }, 'currencies'],
    ] as const) {
      const answer = await saveMoney(values);
      assert.equal(answer.statusCode, 400, field);
      assert.deepEqual(answer.json().details.fields, [field]);
    }
    const saved = await saveMoney({ tax_percent: '10', service_charge_percent: '7.5', rounding_step_idr: 5000 });
    assert.equal(saved.statusCode, 200);
    const now = await money();
    assert.equal(now.service_charge_percent, '7.50');
    assert.equal(now.rounding_step_idr, 5000);
    assert.equal(await step(), true);
    const late = await ask('owner', 'PATCH', '/admin/settings', { version: 1, tax_percent: '5' });
    assert.equal(late.json().code, 'VERSION_CONFLICT');
  });

  test('7.3.8 7.3.10 7.3.11 an old rate hides, and a fixed rate shows', async () => {
    await sql(
      `INSERT INTO exchange_rates (currency, idr_per_unit, fetched_at)
       VALUES ('AUD', 10500, NOW() - INTERVAL '73 hours'), ('USD', 16000, NOW())`,
    );
    assert.equal((await saveMoney({ currencies: ['AUD', 'USD'] })).statusCode, 200);
    const rateOf = async (currency: string) =>
      (await money()).rates.find((rate: { currency: string }) => rate.currency === currency).rate;
    assert.equal(await rateOf('AUD'), null);
    assert.equal(await rateOf('USD'), 16000);
    assert.equal((await ask('owner', 'PUT', '/admin/exchange-rates/AUD', { fixed_rate: 11000 })).statusCode, 200);
    assert.equal(await rateOf('AUD'), 11000);
    assert.equal((await ask('owner', 'PUT', '/admin/exchange-rates/AUD', { fixed_rate: null })).statusCode, 200);
    assert.equal(await rateOf('AUD'), null);
    assert.equal((await ask('owner', 'PUT', '/admin/exchange-rates/IDR', { fixed_rate: 1 })).statusCode, 400);
  });

  test('7.5.1 7.5.2 7.5.3 7.5.11 the look reaches the guest page, and only a PNG is a logo', async () => {
    const guest = async () => (await ask(null, 'GET', '/public/hotel')).json().hotel;
    assert.equal((await guest()).brand_color, null);
    for (const [values, field] of [
      [{ brand_color: 'red' }, 'brand_color'],
      [{ font: 'Comic Sans' }, 'font'],
    ] as const) {
      assert.deepEqual((await saveMoney(values)).json().details.fields, [field]);
    }
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64');
    assert.equal((await saveMoney({ logo: svg })).json().code, 'FILE_TYPE_NOT_ALLOWED');
    const big = Buffer.alloc(1024 * 1024 + 1).toString('base64');
    assert.equal((await saveMoney({ logo: big })).json().code, 'FILE_TOO_LARGE');

    const png = Buffer.alloc(40);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    png.write('IHDR', 12);
    png.writeUInt32BE(10, 16);
    png.writeUInt32BE(10, 20);
    const saved = await saveMoney({ brand_color: '#B47E35', font: 'Lora', logo: png.toString('base64') });
    assert.equal(saved.statusCode, 200);
    const shown = await guest();
    assert.equal(shown.brand_color, '#b47e35');
    assert.equal(shown.font, 'Lora');
    const picture = await ask(null, 'GET', shown.logo_url.replace('/api', ''));
    assert.equal(picture.headers['content-type'], 'image/png');
    assert.deepEqual(picture.rawPayload, png);

    assert.equal((await saveMoney({ brand_color: null, font: null, logo: null })).statusCode, 200);
    assert.equal((await guest()).logo_url, null);
    assert.equal((await ask(null, 'GET', '/public/logo')).statusCode, 404);
  });

  test('a scan suggests a look and saves nothing, at most 5 times in 15 minutes', async () => {
    await redis.del(`scan:${account}`);
    const before = await money();
    const found = await ask('owner', 'POST', '/admin/look/scan', { url: 'hotel.example' });
    assert.deepEqual(found.json(), {
      colors: ['#b47e35'],
      fonts: ['Figtree'],
      font: 'Poppins',
      logo: Buffer.from('logo').toString('base64'),
    });
    const parked = await ask('owner', 'POST', '/admin/look/scan', { url: 'parked.example' });
    assert.equal(parked.statusCode, 422);
    assert.equal(parked.json().code, 'SITE_PARKED');
    assert.deepEqual(await money(), before);
    for (let n = 0; n < 3; n += 1) await ask('owner', 'POST', '/admin/look/scan', { url: 'hotel.example' });
    assert.equal((await ask('owner', 'POST', '/admin/look/scan', { url: 'hotel.example' })).statusCode, 429);
  });

  const settings = async () => (await ask('owner', 'GET', '/admin/settings')).json();
  const change = async (values: object) =>
    ask('owner', 'PATCH', '/admin/settings', { version: (await settings()).version, ...values });

  test('7.5.4 7.5.5 T-162 an address works after its record points here, and only for 1 business', async () => {
    assert.equal((await settings()).domain_target, 'hotel-a.rezervate.test');
    // A lone dot is no address. It must not save as an empty one.
    assert.equal((await change({ custom_domain: '.' })).statusCode, 200);
    assert.equal((await settings()).custom_domain, null);
    for (const custom_domain of ['hotel-b.rezervate.test', 'https://book.example', 'localhost']) {
      const wrong = await change({ custom_domain });
      assert.deepEqual(wrong.json().details.fields, ['custom_domain'], custom_domain);
    }
    assert.equal((await change({ custom_domain: 'not-pointed.example' })).json().code, 'DOMAIN_NOT_POINTED');

    await sql(`UPDATE accounts SET custom_domain = 'taken.example'`, [], other);
    const taken = await change({ custom_domain: 'taken.example' });
    assert.equal(taken.statusCode, 409);
    assert.equal(taken.json().code, 'DOMAIN_IN_USE');

    assert.equal((await change({ custom_domain: 'Book.Example.' })).statusCode, 200);
    assert.equal((await settings()).custom_domain, 'book.example');
    // The guest page answers at the new address and still at the old one.
    const there = await server.inject({ method: 'GET', url: '/public/hotel', headers: { host: 'book.example' } });
    assert.equal(there.statusCode, 200);
    assert.equal((await ask(null, 'GET', '/public/hotel')).statusCode, 200);
    assert.equal((await change({ custom_domain: null })).statusCode, 200);
    assert.equal((await settings()).custom_domain, null);
  });

  test('7.5.6 7.5.8 7.5.9 the booking prefix and the data times keep their limits', async () => {
    const start = await settings();
    assert.equal(start.id_photo_keep_days, 30);
    assert.equal(start.guest_data_keep_months, 60);
    for (const [values, field] of [
      [{ reference_prefix: 'A1' }, 'reference_prefix'],
      [{ id_photo_keep_days: 400 }, 'id_photo_keep_days'],
      [{ guest_data_keep_months: 6 }, 'guest_data_keep_months'],
    ] as const) {
      assert.deepEqual((await change(values)).json().details.fields, [field]);
    }
    const saved = await change({ reference_prefix: 'MRS', id_photo_keep_days: 0, guest_data_keep_months: 120 });
    assert.equal(saved.statusCode, 200);
    const next = await settings();
    assert.deepEqual([next.reference_prefix, next.id_photo_keep_days, next.guest_data_keep_months], ['MRS', 0, 120]);
    // A save of a different value keeps these.
    await change({ tax_compounds_on_service: true });
    assert.equal((await settings()).guest_data_keep_months, 120);
  });

  test('7.5.7 7.5.13 7.5.16 T-163 an empty text shows the standard one, and each version stays', async () => {
    const shown = async (kind: string, locale = 'en') =>
      (await ask(null, 'GET', `/public/texts/${kind}?locale=${locale}`)).json();
    const standard = await shown('privacy');
    assert.equal(standard.version, 'standard-1');
    assert.match(standard.body, /hotel-a/);
    assert.match((await shown('privacy', 'id')).body, /Singapura/);

    const save = (body: string, property_id = hotel) =>
      ask('owner', 'PUT', '/admin/settings/guest-texts/privacy', { property_id, body });
    assert.equal((await save('Our own notice.')).json().version, 1);
    // The same text again is no new version.
    assert.equal((await save('Our own notice.')).json().version, 1);
    assert.deepEqual(await shown('privacy'), { body: 'Our own notice.', version: 'own-1' });
    assert.equal((await save('')).json().version, 2);
    assert.equal((await shown('privacy')).version, 'standard-1');
    assert.equal((await save('x'.repeat(20_001))).statusCode, 400);
    assert.equal((await save('Theirs', otherHotel)).statusCode, 404);
    const kept = await sql(`SELECT body FROM guest_texts WHERE kind = 'privacy' ORDER BY version`);
    assert.deepEqual(
      kept.map((row) => row.body),
      ['Our own notice.', ''],
    );
  });
});
