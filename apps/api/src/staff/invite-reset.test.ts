import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createTestDatabase, hashPassword, readKeys, withAccount } from '@rezervate/db';
import type { Role } from '@rezervate/domain';
import type { Email } from '@rezervate/integrations';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { buildServer } from '../server.ts';
import { COOKIE, startSession } from './sessions.ts';

const PASSWORD = 'an example passphrase';
const NEW_PASSWORD = 'a different passphrase';
// New addresses in each run, because Redis keeps counts for some minutes.
const RUN = randomBytes(4).toString('hex');
const email = (name: string) => `${name}-${RUN}@example.test`;
const HOUR = 60 * 60 * 1000;

describe('invitations and password links', () => {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let server: ReturnType<typeof buildServer>;
  let clock = new Date();
  let account = 0;
  let otherHotel = 0;
  const ids: Record<string, number> = {};
  const sent: Email[] = [];
  let stored = '';

  before(async () => {
    database = await createTestDatabase();
    account = (await database.addBusiness('hotel-a')).accountId;
    const other = await database.addBusiness('hotel-b');
    stored = await hashPassword(PASSWORD);
    const rows = await database.migrator.query(
      `WITH set AS (SELECT set_config('app.current_account_id', $1, true))
       SELECT p.id FROM set, properties p`,
      [String(other.accountId)],
    );
    otherHotel = Number(rows.rows[0]?.id);
    const add = async (name: string, role: Role) => {
      const result = await database.migrator.query(
        `WITH set AS (SELECT set_config('app.current_account_id', $1, true))
         INSERT INTO users (account_id, name, email, role, password_hash)
         SELECT $1::bigint, $2, $3, $4, $5 FROM set RETURNING id`,
        [String(account), name, email(name), role, stored],
      );
      ids[name] = Number(result.rows[0]?.id);
    };
    await add('boss', 'owner');
    await add('manager', 'manager');
    for (const name of ['wayan', 'late', 'off']) await add(name, 'reservations');

    server = buildServer({
      version: 'test',
      checks: [],
      staff: {
        pool: database.pool,
        redis,
        baseDomain: 'rezervate.test',
        webUrl: 'https://rezervate.test',
        keys: readKeys(`1:${randomBytes(32).toString('base64')}`),
        send: async (message) => {
          sent.push(message);
        },
        now: () => clock,
      },
    });
    await server.ready();
  });
  after(async () => {
    await server.close();
    await database.drop();
    redis.disconnect();
  });

  /** A signed in session, without the steps of sign in. */
  async function sessionOf(name: string) {
    const value = await withAccount(database.pool, account, (tx) =>
      startSession(tx, {
        accountId: account,
        userId: ids[name] as number,
        passwordHash: stored,
        complete: true,
        ipAddress: '127.0.0.1',
        userAgent: undefined,
        now: clock,
      }),
    );
    return `${COOKIE}=${value}`;
  }

  const post = (url: string, payload: object = {}, cookie?: string, host = 'hotel-a.rezervate.test') =>
    server.inject({ method: 'POST', url, headers: { host, ...(cookie ? { cookie } : {}) }, payload });
  const me = (cookie: string) =>
    server.inject({ url: '/admin/me', headers: { host: 'hotel-a.rezervate.test', cookie } });
  const invite = async (body: object, as = 'boss') => post('/admin/users', body, await sessionOf(as));
  const confirm = (token: string, password = NEW_PASSWORD, host?: string) =>
    post('/admin/auth/password-reset/confirm', { token, new_password: password }, undefined, host);
  const ask = (address: string) => post('/admin/auth/password-reset/request', { email: address });
  const login = (address: string, password: string) => post('/admin/auth/login', { email: address, password });

  const mailTo = (address: string) => sent.filter((message) => message.to === address);
  const tokenIn = (message: Email | undefined) => message?.text.match(/#([\w-]{43})/)?.[1] as string;
  const answers = (response: Awaited<ReturnType<typeof post>>, status: number, code: string) => {
    assert.equal(response.statusCode, status);
    assert.deepEqual(response.json(), { code });
  };
  /** Password emails go out after the answer. */
  async function arrives(address: string, count: number) {
    for (let i = 0; i < 100 && mailTo(address).length < count; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(mailTo(address).length, count);
  }

  async function sql(statement: string, values: unknown[] = []) {
    const client = await database.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(account)]);
      const result = await client.query(statement, values);
      await client.query('COMMIT');
      return result.rows;
    } finally {
      client.release();
    }
  }

  test('26.2.1 26.2.3 only an owner invites, and 1 address has 1 account', async () => {
    const body = { name: 'Kadek', email: email('kadek'), role: 'reservations' };
    answers(await invite(body, 'manager'), 403, 'FORBIDDEN');
    answers(await post('/admin/users', body), 401, 'UNAUTHENTICATED');
    answers(await invite({ ...body, hotel_ids: [otherHotel] }), 400, 'VALIDATION_FAILED');
    answers(await invite({ ...body, role: 'developer' }), 400, 'VALIDATION_FAILED');
    assert.equal(mailTo(body.email).length, 0);

    const made = await invite(body);
    assert.equal(made.statusCode, 200);
    assert.equal(made.json().email_sent, true);
    answers(await invite({ ...body, email: body.email.toUpperCase() }), 409, 'EMAIL_IN_USE');
    const [user] = await sql('SELECT password_hash, property_scope FROM users WHERE id = $1', [made.json().id]);
    assert.deepEqual(user, { password_hash: null, property_scope: null });
    ids.kadek = made.json().id;
  });

  test('26.2.2 26.2.4 26.2.5 26.2.6 26.2.7 26.2.9 the newest invitation link works 1 time', async () => {
    const [first] = mailTo(email('kadek'));
    const oldToken = tokenIn(first);
    assert.ok(first?.text.includes(`https://hotel-a.rezervate.test/admin/set-password#${oldToken}`));
    assert.ok(first?.text.includes('boss') && first.text.includes('Front desk'));
    const hashes = (await sql('SELECT token_hash FROM auth_verification_tokens')).map((row) => row.token_hash);
    assert.ok(hashes.includes(createHash('sha256').update(oldToken).digest('hex')));
    assert.ok(!hashes.includes(oldToken));

    const boss = await sessionOf('boss');
    assert.deepEqual((await post(`/admin/users/${ids.kadek}/invite`, {}, boss)).json(), { sent: true });
    const token = tokenIn(mailTo(email('kadek'))[1]);
    answers(await confirm(oldToken), 400, 'LINK_INVALID');
    // The link belongs to 1 business.
    answers(await confirm(token, NEW_PASSWORD, 'hotel-b.rezervate.test'), 400, 'LINK_INVALID');
    answers(await confirm(token, 'password1234'), 400, 'PASSWORD_WEAK');
    answers(await confirm(token, 'short'), 400, 'PASSWORD_WEAK');
    assert.deepEqual((await confirm(token)).json(), { done: true });
    answers(await confirm(token), 400, 'LINK_INVALID');
    // A dead link says so, also with a weak password.
    answers(await confirm(token, 'short'), 400, 'LINK_INVALID');

    const [user] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids.kadek]);
    assert.match(user.password_hash, /^\$argon2id\$/);
    assert.equal((await login(email('kadek'), NEW_PASSWORD)).json().next, 'done');
    // The first password is not a change, so there is no message about a change.
    assert.equal(mailTo(email('kadek')).length, 2);

    answers(await post(`/admin/users/${ids.kadek}/invite`, {}, boss), 409, 'STATE_NOT_ALLOWED');
    answers(await post('/admin/users/999999/invite', {}, boss), 404, 'NOT_FOUND');
  });

  test('26.2.2 an invitation link ends after 72 hours', async () => {
    await invite({ name: 'Nyoman', email: email('nyoman'), role: 'housekeeping' });
    clock = new Date(clock.getTime() + 73 * HOUR);
    answers(await confirm(tokenIn(mailTo(email('nyoman'))[0])), 400, 'LINK_INVALID');
  });

  test('26.3.9 26.3.10 asking for a link gives 1 answer and at most 1 email', async () => {
    await invite({ name: 'Komang', email: email('komang'), role: 'reservations' });
    for (const address of [email('wayan'), email('wayan'), email('nobody'), email('komang')]) {
      const response = await ask(address);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.json(), { sent: true });
    }
    await arrives(email('wayan'), 1);
    assert.equal(mailTo(email('nobody')).length, 0);
    // An invited person has only the invitation.
    assert.equal(mailTo(email('komang')).length, 1);
  });

  test('26.3.13 26.3.14 26.5.8 a new password ends all sessions, and the link works 1 time', async () => {
    const sessions = [await sessionOf('wayan'), await sessionOf('wayan')];
    for (const cookie of sessions) assert.equal((await me(cookie)).statusCode, 200);
    // Too many tries at sign in do not stop a person who then sets a new password.
    for (let i = 0; i < 6; i++) await login(email('wayan'), 'not the passphrase');
    // The link of the test before is older than 60 minutes on the clock of this test.
    await redis.del(...(await redis.keys(`mailwait:password:${account}:*`)));
    await ask(email('wayan'));
    await arrives(email('wayan'), 2);
    // A second request does not end the link that the person has. A stranger can send requests.
    await redis.del(...(await redis.keys(`mailwait:password:${account}:*`)));
    const token = tokenIn(mailTo(email('wayan'))[1]);
    await ask(email('wayan'));
    await arrives(email('wayan'), 3);
    assert.deepEqual((await confirm(token)).json(), { done: true });
    answers(await confirm(token), 400, 'LINK_INVALID');
    for (const cookie of sessions) assert.equal((await me(cookie)).statusCode, 401);
    assert.equal((await login(email('wayan'), NEW_PASSWORD)).json().next, 'done');
    assert.match(mailTo(email('wayan')).at(-1)?.text ?? '', /password was changed/);
    const log = await sql("SELECT 1 FROM activity_logs WHERE action = 'staff.password_set' AND actor_user_id = $1", [
      ids.wayan,
    ]);
    assert.equal(log.length, 1);
  });

  test('26.3.13 a password link ends after 60 minutes, and with a switched off account', async () => {
    await ask(email('late'));
    await ask(email('off'));
    await arrives(email('late'), 1);
    await arrives(email('off'), 1);
    await sql('UPDATE users SET is_active = false WHERE id = $1', [ids.off]);
    answers(await confirm(tokenIn(mailTo(email('off'))[0])), 400, 'LINK_INVALID');
    clock = new Date(clock.getTime() + 61 * 60 * 1000);
    answers(await confirm(tokenIn(mailTo(email('late'))[0])), 400, 'LINK_INVALID');
  });
});
