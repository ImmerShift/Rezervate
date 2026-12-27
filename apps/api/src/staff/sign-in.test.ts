import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createTestDatabase, hashPassword, readKeys } from '@rezervate/db';
import { ROLES, type Role } from '@rezervate/domain';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { requireHotel } from '../hotel-scope.ts';
import { buildServer } from '../server.ts';
import { requireStaff } from './require-staff.ts';

const PASSWORD = 'an example passphrase';
// New addresses in each run, because Redis keeps the count of tries for 15 minutes.
const RUN = randomBytes(4).toString('hex');
const email = (name: string) => `${name}-${RUN}@example.test`;
const HOUR = 60 * 60 * 1000;

describe('staff sign in', () => {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let server: ReturnType<typeof buildServer>;
  let clock = new Date();

  before(async () => {
    database = await createTestDatabase();
    const a = await database.addBusiness('hotel-a');
    await database.addBusiness('hotel-b');
    const stored = await hashPassword(PASSWORD);
    const add = (name: string, role: Role) =>
      database.migrator.query(
        `WITH set AS (SELECT set_config('app.current_account_id', $1, true))
         INSERT INTO users (account_id, name, email, role, password_hash)
         SELECT $1::bigint, $2, $3, $4, $5 FROM set`,
        [String(a.accountId), name, email(name), role, stored],
      );
    for (const role of ROLES) await add(role, role);
    for (const name of ['tries', 'other', 'gone', 'changed']) await add(name, 'reservations');

    server = buildServer({
      version: 'test',
      checks: [],
      staff: {
        pool: database.pool,
        redis,
        baseDomain: 'rezervate.test',
        keys: readKeys(`1:${randomBytes(32).toString('base64')}`),
        send: async () => {},
        webUrl: 'https://rezervate.test',
        now: () => clock,
      },
    });
    // A request that only the owner may call. Only this test adds it.
    server.after(() => {
      server.get(
        '/admin/test-owner-only',
        {
          preHandler: [
            requireHotel(database.pool, 'rezervate.test'),
            requireStaff(database.pool, 'manageStaff', () => clock),
          ],
        },
        async () => 'ok',
      );
    });
    await server.ready();
  });
  after(async () => {
    await server.close();
    await database.drop();
    redis.disconnect();
  });

  const signIn = (address: string, password = PASSWORD, headers: Record<string, string> = {}) =>
    server.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { host: 'hotel-a.rezervate.test', ...headers },
      payload: { login: address, password },
    });

  const get = (url: string, cookie?: string, host = 'hotel-a.rezervate.test') =>
    server.inject({ url, headers: { host, ...(cookie ? { cookie } : {}) } });

  const cookieOf = (response: Awaited<ReturnType<typeof signIn>>) =>
    String(response.headers['set-cookie']).split(';')[0] as string;

  /** Runs a statement as the database owner, inside the first business. */
  async function sql(statement: string, values: unknown[] = []) {
    const client = await database.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', '1', true)`);
      const result = await client.query(statement, values);
      await client.query('COMMIT');
      return result.rows;
    } finally {
      client.release();
    }
  }

  test('26.3.1 26.4.3 26.4.4 26.5.6 signs in with a safe cookie, and keeps only its hash', async () => {
    const response = await signIn(` ${email('reservations').toUpperCase()} `);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { next: 'done', methods: [], has_email: true });
    const header = String(response.headers['set-cookie']);
    assert.match(header, /^__Host-staff=[\w-]{43}; Path=\/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict$/);
    assert.equal(response.headers['cache-control'], 'no-store');

    const value = cookieOf(response).split('=')[1] as string;
    const stored = (await sql('SELECT id FROM user_sessions')).map((row) => row.id);
    assert.ok(!stored.includes(value));
    assert.ok(stored.includes(createHash('sha256').update(value).digest('hex')));
    const log = await sql("SELECT 1 FROM activity_logs WHERE action = 'staff.signed_in'");
    assert.equal(log.length, 1);

    const me = await get('/admin/me', cookieOf(response));
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.role, 'reservations');
    assert.deepEqual(me.json().permissions, ['B03', 'B04', 'B73']);
    assert.deepEqual(
      me.json().hotels.map((hotel: { name: string }) => hotel.name),
      ['Hotel hotel-a'],
    );
  });

  test('26.3.2 a wrong email and a wrong password give the same answer and the same work', async () => {
    const timed = async (address: string) => {
      const start = performance.now();
      const response = await signIn(address, 'not the passphrase');
      return { response, ms: performance.now() - start };
    };
    const wrongPassword = await timed(email('other'));
    const wrongEmail = await timed(email('nobody'));
    for (const { response } of [wrongPassword, wrongEmail]) {
      assert.equal(response.statusCode, 401);
      assert.deepEqual(response.json(), { code: 'LOGIN_FAILED' });
      assert.equal(response.headers['set-cookie'], undefined);
    }
    // Without the password check, an unknown address answers in a few milliseconds.
    assert.ok(wrongEmail.ms > wrongPassword.ms / 3, `${wrongEmail.ms} and ${wrongPassword.ms}`);
  });

  test('26.3.6 after 5 wrong tries the 6th try is refused, also with the right password', async () => {
    for (let n = 1; n <= 5; n += 1) assert.equal((await signIn(email('tries'), 'wrong')).statusCode, 401);
    const sixth = await signIn(email('tries'));
    assert.equal(sixth.statusCode, 429);
    assert.deepEqual(sixth.json(), { code: 'TOO_MANY_ATTEMPTS' });
    assert.equal((await signIn(email('other'))).statusCode, 200);
  });

  test('26.3.3 26.3.7 owner, manager and accountant are not signed in before the second code', async () => {
    for (const role of ['owner', 'manager', 'accountant'] as const) {
      const response = await signIn(email(role));
      assert.deepEqual(response.json(), { next: 'set_up_second_factor', methods: [], has_email: true });
      assert.equal((await get('/admin/me', cookieOf(response))).statusCode, 401, role);
    }
  });

  test('26.1.2 26.1.3 the server examines the sign in and the role of each request', async () => {
    for (const url of ['/admin/me', '/admin/test-owner-only']) {
      const without = await get(url);
      assert.equal(without.statusCode, 401);
      assert.deepEqual(without.json(), { code: 'UNAUTHENTICATED' });
      assert.equal((await get(url, '__Host-staff=invented')).statusCode, 401);
    }
    for (const role of ['reservations', 'marketing', 'housekeeping'] as const) {
      const cookie = cookieOf(await signIn(email(role)));
      assert.equal((await get('/admin/me', cookie)).statusCode, 200, role);
      const refused = await get('/admin/test-owner-only', cookie);
      assert.equal(refused.statusCode, 403, role);
      assert.deepEqual(refused.json(), { code: 'FORBIDDEN' });
    }
  });

  test('24.2.2 a session of one hotel does not work at another hotel', async () => {
    const cookie = cookieOf(await signIn(email('reservations')));
    assert.equal((await get('/admin/me', cookie, 'hotel-b.rezervate.test')).statusCode, 401);
    assert.equal((await signIn(email('reservations'), PASSWORD, { host: 'hotel-b.rezervate.test' })).statusCode, 401);
  });

  test('26.4.1 26.4.2 a session ends after 12 idle hours, and after 7 days of use', async () => {
    const start = new Date();
    clock = start;
    const idle = cookieOf(await signIn(email('reservations')));
    clock = new Date(start.getTime() + 11 * HOUR);
    assert.equal((await get('/admin/me', idle)).statusCode, 200);
    clock = new Date(clock.getTime() + 13 * HOUR);
    assert.equal((await get('/admin/me', idle)).statusCode, 401);

    clock = start;
    const used = cookieOf(await signIn(email('reservations')));
    for (let hours = 10; hours < 7 * 24; hours += 10) {
      clock = new Date(start.getTime() + hours * HOUR);
      assert.equal((await get('/admin/me', used)).statusCode, 200, `after ${hours} hours`);
    }
    clock = new Date(start.getTime() + 7 * 24 * HOUR);
    assert.equal((await get('/admin/me', used)).statusCode, 401);
    clock = new Date();
  });

  test('26.2.10 26.5.2 a switched off account and a new password end the session', async () => {
    const gone = cookieOf(await signIn(email('gone')));
    await sql('UPDATE users SET is_active = false WHERE email = $1', [email('gone')]);
    assert.equal((await get('/admin/me', gone)).statusCode, 401);
    assert.equal((await signIn(email('gone'))).statusCode, 401);

    const changed = cookieOf(await signIn(email('changed')));
    await sql('UPDATE users SET password_hash = $1 WHERE email = $2', [
      await hashPassword('a different passphrase'),
      email('changed'),
    ]);
    assert.equal((await get('/admin/me', changed)).statusCode, 401);
  });

  test('sign out ends the session', async () => {
    const cookie = cookieOf(await signIn(email('reservations')));
    const out = await server.inject({
      method: 'POST',
      url: '/admin/auth/logout',
      headers: { host: 'hotel-a.rezervate.test', cookie },
    });
    assert.deepEqual(out.json(), { signed_in: false });
    assert.match(String(out.headers['set-cookie']), /^__Host-staff=; Path=\/; Max-Age=0;/);
    assert.equal((await get('/admin/me', cookie)).statusCode, 401);
  });

  test('a page of a different web address cannot send a change', async () => {
    const foreign = await signIn(email('reservations'), PASSWORD, { origin: 'https://evil.example' });
    assert.equal(foreign.statusCode, 403);
    const own = await signIn(email('reservations'), PASSWORD, { origin: 'https://hotel-a.rezervate.test' });
    assert.equal(own.statusCode, 200);
  });

  test('refuses a request without a name or a password', async () => {
    for (const payload of [{}, { login: '', password: PASSWORD }, { login: email('other'), password: '' }]) {
      const response = await server.inject({
        method: 'POST',
        url: '/admin/auth/login',
        headers: { host: 'hotel-a.rezervate.test' },
        payload,
      });
      assert.equal(response.statusCode, 400, JSON.stringify(payload));
      assert.deepEqual(response.json(), { code: 'VALIDATION_FAILED' });
    }
  });
});
