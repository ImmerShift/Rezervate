import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createTestDatabase, hashPassword, readKeys, withAccount } from '@rezervate/db';
import type { Role } from '@rezervate/domain';
import type { Email } from '@rezervate/integrations';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import sharp from 'sharp';
import { buildServer } from '../server.ts';
import { COOKIE, passwordSig, startSession } from './sessions.ts';

const PASSWORD = 'an example passphrase';
const NEW_PASSWORD = 'a different passphrase';
// New addresses in each run, because Redis keeps counts for some minutes.
const RUN = randomBytes(4).toString('hex');
const email = (name: string) => `${name}-${RUN}@example.test`;

describe('staff accounts', () => {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let server: ReturnType<typeof buildServer>;
  let account = 0;
  let hotel = 0;
  let otherPerson = 0;
  const ids: Record<string, number> = {};
  const sent: Email[] = [];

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
    account = (await database.addBusiness('hotel-a')).accountId;
    const other = (await database.addBusiness('hotel-b')).accountId;
    otherPerson = Number((await sql('SELECT id FROM users', [], other))[0].id);
    hotel = Number((await sql('SELECT id FROM properties'))[0].id);
    const stored = await hashPassword(PASSWORD);
    const add = async (name: string, role: Role) => {
      const [row] = await sql(
        'INSERT INTO users (account_id, name, email, role, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [account, name, email(name), role, stored],
      );
      ids[name] = Number(row.id);
    };
    await add('boss', 'owner');
    await add('second', 'owner');
    await add('manager', 'manager');
    await add('wayan', 'reservations');
    await add('putu', 'accountant');
    await sql('UPDATE users SET email_2fa_enabled_at = NOW() WHERE id = $1', [ids.putu]);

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
    const [row] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids[name]]);
    const value = await withAccount(database.pool, account, (tx) =>
      startSession(tx, {
        accountId: account,
        userId: ids[name] as number,
        passwordHash: row.password_hash,
        complete: true,
        ipAddress: '127.0.0.1',
        userAgent: undefined,
        now: new Date(),
      }),
    );
    return `${COOKIE}=${value}`;
  }

  const request = (
    method: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT',
    url: string,
    cookie: string,
    payload?: object,
  ) =>
    server.inject({
      method,
      url,
      headers: { host: 'hotel-a.rezervate.test', cookie },
      ...(payload ? { payload } : {}),
    });
  const me = (cookie: string) => request('GET', '/admin/me', cookie);
  const change = async (name: string, body: object, as = 'boss') =>
    request('PATCH', `/admin/users/${ids[name]}`, await sessionOf(as), body);
  const answers = (response: Awaited<ReturnType<typeof request>>, status: number, code: string) => {
    assert.equal(response.statusCode, status);
    assert.deepEqual(response.json(), { code });
  };
  const changes = async (name: string) =>
    (await sql('SELECT action FROM activity_logs WHERE subject_id = $1 ORDER BY id', [ids[name]])).map(
      (row) => row.action,
    );

  test('26.1.3 26.2.8 an owner sees the staff list, with no secrets', async () => {
    answers(await request('GET', '/admin/users', await sessionOf('wayan')), 403, 'FORBIDDEN');
    // A manager sees only the people that a manager may help.
    const helped = (await request('GET', '/admin/users', await sessionOf('manager'))).json().items;
    assert.deepEqual(helped.map((item: { name: string }) => item.name).sort(), ['putu', 'wayan']);
    const response = await request('GET', '/admin/users', await sessionOf('boss'));
    assert.equal(response.statusCode, 200);
    assert.doesNotMatch(response.body, /argon2|totp|password/);
    const { items, hotels } = response.json();
    assert.deepEqual(hotels, [{ id: hotel, name: 'Hotel hotel-a' }]);
    const byName = Object.fromEntries(items.map((item: { name: string }) => [item.name, item]));
    assert.equal(byName['Example owner'].invited, true);
    assert.equal(byName.putu.second_factor_on, true);
    assert.equal(byName.wayan.invited, false);
    // Only the accounts of this business.
    assert.equal(items.length, 6);
  });

  test('26.5.3 26.5.6 a new role and a switch off end all sessions at once', async () => {
    const before = await sessionOf('wayan');
    assert.equal((await change('wayan', { name: 'Wayan Sari', hotel_ids: [hotel] })).statusCode, 200);
    // A new name or hotel limit keeps the session.
    assert.equal((await me(before)).statusCode, 200);
    assert.equal((await change('wayan', { role: 'manager' })).statusCode, 200);
    assert.equal((await me(before)).statusCode, 401);

    const after = await sessionOf('wayan');
    assert.equal((await change('wayan', { is_active: false })).statusCode, 200);
    assert.equal((await me(after)).statusCode, 401);
    assert.equal((await change('wayan', { is_active: true })).statusCode, 200);
    assert.deepEqual(await changes('wayan'), [
      'staff.changed',
      'staff.role_changed',
      'staff.switched_off',
      'staff.switched_on',
    ]);
  });

  test('26.1.3 26.5.3 a person of a different business is not found', async () => {
    const boss = await sessionOf('boss');
    answers(await request('PATCH', `/admin/users/${otherPerson}`, boss, { is_active: false }), 404, 'NOT_FOUND');
    answers(await change('wayan', { hotel_ids: [999999] }), 400, 'VALIDATION_FAILED');
    answers(await change('wayan', { role: 'developer' }), 400, 'VALIDATION_FAILED');
    answers(await change('second', { is_active: false }, 'manager'), 403, 'FORBIDDEN');
  });

  test('26.5.4 1 active owner always stays, also when 2 owners change each other at once', async () => {
    const [boss, second] = [await sessionOf('boss'), await sessionOf('second')];
    const both = await Promise.all([
      request('PATCH', `/admin/users/${ids.second}`, boss, { role: 'manager' }),
      request('PATCH', `/admin/users/${ids.boss}`, second, { role: 'manager' }),
    ]);
    const owners = await sql(
      "SELECT id FROM users WHERE role = 'owner' AND is_active AND password_hash IS NOT NULL ORDER BY id",
    );
    assert.equal(owners.length, 1, both.map((response) => response.body).join(' '));

    // The owner who stays cannot step down or switch off.
    const stays = Number(owners[0].id) === ids.boss ? 'boss' : 'second';
    answers(await change(stays, { role: 'manager' }, stays), 409, 'LAST_OWNER');
    answers(await change(stays, { is_active: false }, stays), 409, 'LAST_OWNER');
    await sql("UPDATE users SET role = 'owner' WHERE id = ANY($1)", [[ids.boss, ids.second]]);
  });

  test('26.2.10 a switch off ends the open link, also after a switch on', async () => {
    const boss = await sessionOf('boss');
    const invited = email('nyoman');
    const made = await request('POST', '/admin/users', boss, { name: 'Nyoman', email: invited, role: 'reservations' });
    const token = sent.find((message) => message.to === invited)?.text.match(/#([\w-]{43})/)?.[1];
    ids.nyoman = made.json().id;
    await change('nyoman', { is_active: false });
    await change('nyoman', { is_active: true });
    const confirm = await server.inject({
      method: 'POST',
      url: '/admin/auth/password-reset/confirm',
      headers: { host: 'hotel-a.rezervate.test' },
      payload: { token, new_password: NEW_PASSWORD },
    });
    answers(confirm, 400, 'LINK_INVALID');
    answers(await request('POST', `/admin/users/${ids.nyoman}/invite`, await sessionOf('manager')), 403, 'FORBIDDEN');
  });

  test('26.1.4 26.1.5 a limited person gets only the hotels of the limit, and an owner has no limit', async () => {
    const [second] = await sql(
      "INSERT INTO properties (account_id, code, name, slug) VALUES ($1, 'H2', 'Second hotel', 'second') RETURNING id",
      [account],
    );
    assert.equal((await change('manager', { hotel_ids: [hotel] })).statusCode, 200);
    const cookie = await sessionOf('manager');
    assert.deepEqual(
      (await me(cookie)).json().hotels.map((item: { id: number }) => item.id),
      [hotel],
    );
    answers(await request('PATCH', '/admin/me', cookie, { active_hotel_id: Number(second.id) }), 403, 'FORBIDDEN');

    answers(await change('boss', { hotel_ids: [hotel] }, 'boss'), 400, 'VALIDATION_FAILED');
    const invite = { name: 'Limited owner', email: email('limited'), role: 'owner', hotel_ids: [hotel] };
    answers(await request('POST', '/admin/users', await sessionOf('boss'), invite), 400, 'VALIDATION_FAILED');
    // A limited person who becomes owner loses the limit.
    assert.equal((await change('manager', { role: 'owner' })).statusCode, 200);
    const [user] = await sql('SELECT property_scope FROM users WHERE id = $1', [ids.manager]);
    assert.equal(user.property_scope, null);
    await change('manager', { role: 'manager', hotel_ids: [] });
    await sql('UPDATE properties SET is_active = false WHERE id = $1', [second.id]);
  });

  test('26.5.2 a password reset wins over a password change that is running', async () => {
    const cookie = await sessionOf('wayan');
    const [before] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids.wayan]);
    const reset = await hashPassword('the passphrase of the reset');
    const running = request('PATCH', '/admin/me', cookie, {
      current_password: PASSWORD,
      new_password: NEW_PASSWORD,
    });
    // The password check takes much longer than this, so the reset lands in the middle of it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await sql('UPDATE users SET password_hash = $2 WHERE id = $1', [ids.wayan, reset]);
    const answer = await running;
    const [after] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids.wayan]);
    // The next test signs in with the first password.
    await sql('UPDATE users SET password_hash = $2 WHERE id = $1', [ids.wayan, before.password_hash]);
    assert.equal(answer.statusCode, 401);
    assert.equal(after.password_hash, reset);
  });

  test('26.5.3 26.5.7 a new role during a sign in does not get a session without the second code', async () => {
    // A role that needs no second code at the start.
    await sql("UPDATE users SET role = 'reservations' WHERE id = $1", [ids.wayan]);
    const running = server.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { host: 'hotel-a.rezervate.test' },
      payload: { login: email('wayan'), password: PASSWORD },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await sql("UPDATE users SET role = 'manager' WHERE id = $1", [ids.wayan]);
    const answer = await running;
    assert.notEqual(answer.json().next, 'done');
  });

  test('26.5.5 26.5.8 an owner resets the second code of a person', async () => {
    const before = await sessionOf('putu');
    assert.equal((await change('putu', { reset_second_factor: true })).statusCode, 200);
    assert.equal((await me(before)).statusCode, 401);
    const [user] = await sql('SELECT email_2fa_enabled_at, totp_enabled_at FROM users WHERE id = $1', [ids.putu]);
    assert.deepEqual(user, { email_2fa_enabled_at: null, totp_enabled_at: null });
    assert.match(sent.filter((message) => message.to === email('putu')).at(-1)?.text ?? '', /was removed/);
    assert.deepEqual(await changes('putu'), ['staff.second_factor_reset']);
  });

  test('26.5.1 a person changes the own name, language and hotel', async () => {
    const cookie = await sessionOf('manager');
    const save = (body: object) => request('PATCH', '/admin/me', cookie, body);
    answers(await save({ name: 'x' }), 400, 'VALIDATION_FAILED');
    answers(await save({ active_hotel_id: 999999 }), 403, 'FORBIDDEN');
    // The role does not come from this request.
    assert.deepEqual((await save({ name: 'Made Ayu', locale: 'id', active_hotel_id: hotel, role: 'owner' })).json(), {
      saved: true,
    });
    const { user, active_hotel_id } = (await me(cookie)).json();
    assert.deepEqual(
      { name: user.name, locale: user.locale, role: user.role, active_hotel_id },
      { name: 'Made Ayu', locale: 'id', role: 'manager', active_hotel_id: hotel },
    );
  });

  test('26.5.2 26.2.4 a new password needs the current one, and ends the other sessions', async () => {
    const [here, there] = [await sessionOf('manager'), await sessionOf('manager')];
    await sql(
      `INSERT INTO auth_verification_tokens (account_id, guard_scope, purpose, target_identifier, token_hash, expires_at)
       VALUES ($1, 'staff', 'password_reset', $2, 'open link', NOW() + INTERVAL '1 hour')`,
      [account, email('manager')],
    );
    const save = (body: object) => request('PATCH', '/admin/me', here, body);
    answers(await save({ new_password: NEW_PASSWORD }), 401, 'LOGIN_FAILED');
    answers(await save({ new_password: NEW_PASSWORD, current_password: 'not it' }), 401, 'LOGIN_FAILED');
    answers(await save({ new_password: 'password1234', current_password: PASSWORD }), 400, 'PASSWORD_WEAK');
    assert.equal((await me(there)).statusCode, 200);
    assert.equal((await save({ new_password: NEW_PASSWORD, current_password: PASSWORD })).statusCode, 200);
    assert.equal((await me(here)).statusCode, 200);
    assert.equal((await me(there)).statusCode, 401);
    // A new password also ends the links that are open.
    const [link] = await sql("SELECT consumed_at FROM auth_verification_tokens WHERE token_hash = 'open link'");
    assert.ok(link.consumed_at);
    const [user] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids.manager]);
    const [session] = await sql('SELECT password_sig FROM user_sessions WHERE user_id = $1', [ids.manager]);
    assert.equal(session.password_sig, passwordSig(user.password_hash));
  });

  test('26.3.6 26.3.7 a reset of the own second code needs the password, with 5 tries', async () => {
    const cookie = await sessionOf('second');
    const save = (body: object) => request('PATCH', '/admin/me', cookie, body);
    for (let attempt = 0; attempt < 5; attempt++) {
      answers(await save({ reset_second_factor: true, current_password: 'not it' }), 401, 'LOGIN_FAILED');
    }
    answers(await save({ reset_second_factor: true, current_password: PASSWORD }), 429, 'TOO_MANY_ATTEMPTS');
    await redis.del(...(await redis.keys(`me:${account}:*`)));
    const done = await save({ reset_second_factor: true, current_password: PASSWORD });
    assert.deepEqual(done.json(), { saved: true });
    assert.match(String(done.headers['set-cookie']), /Max-Age=0/);
    assert.equal((await me(cookie)).statusCode, 401);
  });

  /** A real JPEG with hidden EXIF metadata, so tests also verify metadata is stripped. */
  const jpeg = async (side: number) =>
    (
      await sharp({ create: { width: side, height: side, channels: 3, background: '#336644' } })
        .withExif({ IFD0: { Copyright: 'invented gps data' } })
        .jpeg()
        .toBuffer()
    ).toString('base64');

  test('a person sets and removes their own picture without keeping EXIF data, and an owner sees it', async () => {
    // Earlier tests change this role. A manager can help the front desk only.
    await sql("UPDATE users SET role = 'reservations' WHERE id = $1", [ids.wayan]);
    const wayan = await sessionOf('wayan');
    const photoUrl = `/admin/users/${ids.wayan}/photo`;
    assert.equal((await me(wayan)).json().user.photo, null);
    assert.equal((await request('PUT', '/admin/me/photo', wayan, { image: await jpeg(256) })).statusCode, 200);
    assert.equal(typeof (await me(wayan)).json().user.photo, 'number');

    const boss = await sessionOf('boss');
    const seen = await request('GET', photoUrl, boss);
    assert.equal(seen.headers['content-type'], 'image/jpeg');
    const info = await sharp(seen.rawPayload).metadata();
    assert.equal(info.format, 'jpeg');
    assert.equal(info.width, 256);
    assert.equal(info.exif, undefined);
    assert.ok(!seen.rawPayload.includes('invented gps data'));

    const list = (await request('GET', '/admin/users', boss)).json().items;
    assert.equal(typeof list.find((item: { id: number }) => item.id === ids.wayan).photo, 'number');

    // A colleague cannot see it. A manager can see it and change it, but not the picture of an owner.
    answers(await request('GET', photoUrl, await sessionOf('putu')), 403, 'FORBIDDEN');
    const manager = await sessionOf('manager');
    assert.equal((await request('GET', photoUrl, manager)).statusCode, 200);
    assert.equal((await request('PUT', photoUrl, manager, { image: await jpeg(128) })).statusCode, 200);
    const ofBoss = `/admin/users/${ids.boss}/photo`;
    answers(await request('PUT', ofBoss, manager, { image: await jpeg(128) }), 403, 'FORBIDDEN');
    answers(await request('DELETE', ofBoss, await sessionOf('wayan')), 403, 'FORBIDDEN');
    // A person of a different business is not found.
    answers(
      await request('PUT', `/admin/users/${otherPerson}/photo`, boss, { image: await jpeg(128) }),
      403,
      'FORBIDDEN',
    );

    assert.equal((await request('DELETE', '/admin/me/photo', wayan)).statusCode, 200);
    answers(await request('GET', photoUrl, boss), 404, 'NOT_FOUND');
    assert.deepEqual((await changes('wayan')).slice(-3), [
      'staff.photo_changed',
      'staff.photo_changed',
      'staff.photo_removed',
    ]);
  });

  test('only a small JPEG becomes a picture', async () => {
    const wayan = await sessionOf('wayan');
    const wrong = [
      Buffer.from('<svg onload="alert(1)"/>').toString('base64'),
      await jpeg(600),
      Buffer.alloc(100_001).toString('base64'),
      // Shorter than the first mark of a JPEG.
      'AA==',
    ];
    for (const image of wrong) {
      answers(await request('PUT', '/admin/me/photo', wayan, { image }), 400, 'VALIDATION_FAILED');
    }
    assert.equal((await me(wayan)).json().user.photo, null);
  });

  test('a person writes their own job title, and an owner can change it', async () => {
    const putu = await sessionOf('putu');
    assert.equal((await request('PATCH', '/admin/me', putu, { title: '  Senior accountant ' })).statusCode, 200);
    assert.equal((await me(putu)).json().user.title, 'Senior accountant');
    assert.equal((await change('putu', { title: 'Finance lead' })).statusCode, 200);
    const list = (await request('GET', '/admin/users', await sessionOf('boss'))).json().items;
    assert.equal(list.find((item: { id: number }) => item.id === ids.putu).title, 'Finance lead');
    // The title gives no right. An empty title removes it.
    assert.equal((await request('GET', '/admin/users', putu)).statusCode, 403);
    assert.equal((await request('PATCH', '/admin/me', putu, { title: '' })).statusCode, 200);
    assert.equal((await me(putu)).json().user.title, null);
  });

  const signIn = (login: string, password: string) =>
    server.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { host: 'hotel-a.rezervate.test' },
      payload: { login, password },
    });
  const cookieOf = (response: Awaited<ReturnType<typeof signIn>>) =>
    String(response.headers['set-cookie']).split(';')[0] as string;

  test('a person with a phone number only starts with a temporary password and must change it', async () => {
    const boss = await sessionOf('boss');
    const invite = (body: object) => request('POST', '/admin/users', boss, body);
    const person = { name: 'Nyoman', role: 'reservations' };
    answers(await invite(person), 400, 'VALIDATION_FAILED');
    answers(await invite({ ...person, phone: 'call me' }), 400, 'VALIDATION_FAILED');

    const before = sent.length;
    const made = (await invite({ ...person, phone: '0812-3456-7890' })).json();
    assert.match(made.temporary_password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal(sent.length, before, 'no email goes out');
    answers(await invite({ ...person, phone: '+62 812 3456 7890' }), 409, 'EMAIL_IN_USE');

    const first = await signIn('+6281234567890', made.temporary_password);
    assert.deepEqual(first.json(), { next: 'done', methods: [], has_email: false });
    const cookie = cookieOf(first);
    assert.equal((await me(cookie)).json().user.must_change_password, true);
    const small = await jpeg(64);
    answers(await request('PUT', '/admin/me/photo', cookie, { image: small }), 403, 'PASSWORD_CHANGE_REQUIRED');
    answers(await request('PATCH', '/admin/me', cookie, { name: 'Other' }), 403, 'PASSWORD_CHANGE_REQUIRED');
    const change = (body: object) => request('PATCH', '/admin/me', cookie, body);
    const current_password = made.temporary_password;
    answers(await change({ current_password, new_password: current_password }), 400, 'PASSWORD_UNCHANGED');
    assert.equal((await change({ current_password, new_password: NEW_PASSWORD })).statusCode, 200);
    assert.equal((await me(cookie)).json().user.must_change_password, false);
    assert.equal((await request('PUT', '/admin/me/photo', cookie, { image: small })).statusCode, 200);

    // Without an email the owner can set a new temporary password, and the old session ends.
    const again = await request('POST', `/admin/users/${made.id}/temporary-password`, boss, {});
    assert.equal(again.statusCode, 200);
    assert.equal((await me(cookie)).statusCode, 401);
    assert.equal((await signIn('081234567890', NEW_PASSWORD)).statusCode, 401);
    assert.equal((await signIn('081234567890', again.json().temporary_password)).statusCode, 200);
    // The only way to sign in cannot go.
    answers(await request('PATCH', `/admin/users/${made.id}`, boss, { phone: '' }), 400, 'VALIDATION_FAILED');
  });

  test('a temporary password reaches no person with an own password, and no owner for a manager', async () => {
    const set = async (name: string, as: string) =>
      request('POST', `/admin/users/${ids[name]}/temporary-password`, await sessionOf(as), {});
    answers(await set('putu', 'boss'), 409, 'STATE_NOT_ALLOWED');
    answers(await set('boss', 'boss'), 403, 'FORBIDDEN');
    answers(await set('boss', 'manager'), 403, 'FORBIDDEN');
    answers(await set('putu', 'wayan'), 403, 'FORBIDDEN');
  });

  test('a person adds a phone number with the current password, and then signs in with it', async () => {
    const [before] = await sql('SELECT password_hash FROM users WHERE id = $1', [ids.putu]);
    await sql('UPDATE users SET password_hash = $2 WHERE id = $1', [ids.putu, await hashPassword(PASSWORD)]);
    const putu = await sessionOf('putu');
    answers(await request('PATCH', '/admin/me', putu, { phone: '081999000111' }), 401, 'LOGIN_FAILED');
    const add = { phone: '081999000111', current_password: PASSWORD };
    assert.equal((await request('PATCH', '/admin/me', putu, add)).statusCode, 200);
    assert.equal((await signIn('+62 819 9900 0111', PASSWORD)).statusCode, 200);
    await sql('UPDATE users SET password_hash = $2 WHERE id = $1', [ids.putu, before.password_hash]);
  });

  test('a person adds an email only with the code that went to it', async () => {
    const boss = await sessionOf('boss');
    const made = (
      await request('POST', '/admin/users', boss, { name: 'Ketut', role: 'housekeeping', phone: '081234000222' })
    ).json();
    const cookie = cookieOf(await signIn('081234000222', made.temporary_password));
    const own = 'an own passphrase for ketut';
    await request('PATCH', '/admin/me', cookie, { current_password: made.temporary_password, new_password: own });

    const address = email('ketut');
    answers(
      await request('POST', '/admin/me/email', cookie, { email: address, current_password: 'wrong' }),
      401,
      'LOGIN_FAILED',
    );
    answers(
      await request('POST', '/admin/me/email', cookie, { email: email('putu'), current_password: own }),
      409,
      'EMAIL_IN_USE',
    );
    assert.equal(
      (await request('POST', '/admin/me/email', cookie, { email: address, current_password: own })).statusCode,
      200,
    );
    assert.equal(sent.at(-1)?.to, address);
    const code = sent.at(-1)?.text.match(/\d{6}/)?.[0] as string;
    // The code does not prove a different address.
    answers(
      await request('POST', '/admin/me/email/confirm', cookie, { email: email('other'), code }),
      400,
      'CODE_WRONG',
    );
    assert.equal((await request('POST', '/admin/me/email/confirm', cookie, { email: address, code })).statusCode, 200);
    assert.equal((await me(cookie)).json().user.email, address);
    answers(await request('POST', '/admin/me/email/confirm', cookie, { email: address, code }), 400, 'CODE_EXPIRED');
    assert.equal((await signIn(address, own)).statusCode, 200);

    // Clear the single failed-confirm count from the expired check above so the next test counts 5 tries cleanly.
    const resetVerifyTries = async () => {
      const keys = await redis.keys(`email_verify:${account}:*`);
      if (keys.length) await redis.del(...keys);
    };
    await resetVerifyTries();

    // 5 wrong guesses close the email code even if the person resets their password-check tries in between.
    const nextAddress = email('ketut-next');
    assert.equal(
      (await request('POST', '/admin/me/email', cookie, { email: nextAddress, current_password: own })).statusCode,
      200,
    );
    const nextCode = sent.at(-1)?.text.match(/\d{6}/)?.[0] as string;
    const wrongCode = nextCode === '000000' ? '000001' : '000000';
    for (let attempt = 0; attempt < 4; attempt++) {
      answers(
        await request('POST', '/admin/me/email/confirm', cookie, { email: nextAddress, code: wrongCode }),
        400,
        'CODE_WRONG',
      );
    }
    // Calling /admin/me/email with an already-taken address must not reset email_verify tries.
    answers(
      await request('POST', '/admin/me/email', cookie, { email: email('putu'), current_password: own }),
      409,
      'EMAIL_IN_USE',
    );
    answers(
      await request('POST', '/admin/me/email/confirm', cookie, { email: nextAddress, code: wrongCode }),
      400,
      'CODE_WRONG',
    );
    answers(
      await request('POST', '/admin/me/email/confirm', cookie, { email: nextAddress, code: nextCode }),
      429,
      'TOO_MANY_ATTEMPTS',
    );
    await resetVerifyTries();
    // Even after the Redis counter expires, the closed token cannot be reused.
    answers(
      await request('POST', '/admin/me/email/confirm', cookie, { email: nextAddress, code: nextCode }),
      400,
      'CODE_EXPIRED',
    );
  });

  test('IT support helps a locked out owner by email only, and sees nothing else', async () => {
    const [{ id }] = await sql(
      `INSERT INTO users (account_id, name, email, role, password_hash, email_2fa_enabled_at)
       VALUES ($1, 'helper', $2, 'it_support', $3, NOW()) RETURNING id`,
      [account, email('helper'), await hashPassword(PASSWORD)],
    );
    ids.helper = Number(id);
    const it = await sessionOf('helper');
    const path = `/admin/owners/${ids.boss}`;
    await sql('UPDATE users SET email_2fa_enabled_at = NOW() WHERE id = $1', [ids.boss]);
    const boss = await sessionOf('boss');

    // No other data of the business, and no other account.
    assert.equal((await request('GET', '/admin/users', it)).statusCode, 403);
    assert.equal((await request('POST', `/admin/users/${ids.wayan}/temporary-password`, it, {})).statusCode, 403);
    assert.equal((await request('POST', `/admin/owners/${ids.wayan}/reset-link`, it, {})).statusCode, 404);
    assert.equal((await request('POST', `/admin/owners/${otherPerson}/reset-link`, it, {})).statusCode, 404);
    assert.equal((await request('GET', '/admin/owners', boss)).statusCode, 403);
    const list = (await request('GET', '/admin/owners', it)).json();
    assert.ok(list.items.some((owner: { id: number }) => owner.id === ids.boss));

    sent.length = 0;
    const link = await request('POST', `${path}/reset-link`, it, {});
    assert.equal(link.statusCode, 200);
    // The link is only in the email of the owner, not in the answer.
    assert.deepEqual(link.json(), { sent: true });
    assert.equal(sent[0]?.to, email('boss'));
    assert.match(sent[0]?.text ?? '', /helper \(IT support\)[\s\S]*set-password#/);
    answers(await request('POST', `${path}/reset-link`, it, {}), 429, 'EMAIL_WAIT');

    sent.length = 0;
    assert.equal((await request('POST', `${path}/reset-second-code`, it, {})).statusCode, 200);
    const [row] = await sql('SELECT email_2fa_enabled_at FROM users WHERE id = $1', [ids.boss]);
    assert.equal(row.email_2fa_enabled_at, null);
    assert.equal((await me(boss)).statusCode, 401);
    assert.equal(sent[0]?.to, email('boss'));
    assert.match(sent[0]?.text ?? '', /helper \(IT support\) removed/);

    // An owner with no email gets no notice, so IT support cannot act. Rezervate helps that owner.
    await sql(`UPDATE users SET email = NULL, phone = '+6281200000999' WHERE id = $1`, [ids.boss]);
    answers(await request('POST', `${path}/reset-link`, it, {}), 409, 'STATE_NOT_ALLOWED');
    await sql('UPDATE users SET email = $2, phone = NULL WHERE id = $1', [ids.boss, email('boss')]);
  });

  test('26.5.4 an owner with a temporary password is not the owner who stays', async () => {
    await sql(`UPDATE users SET must_change_password = TRUE, is_active = TRUE WHERE id = $1`, [ids.second]);
    await sql(`UPDATE users SET role = 'owner', is_active = TRUE, must_change_password = FALSE WHERE id = $1`, [
      ids.boss,
    ]);
    answers(await change('boss', { is_active: false }), 409, 'LAST_OWNER');
    await sql('UPDATE users SET must_change_password = FALSE WHERE id = $1', [ids.second]);
  });
});
