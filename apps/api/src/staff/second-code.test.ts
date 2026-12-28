import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { createTestDatabase, hashPassword, readKeys, totpCode, totpCounter } from '@rezervate/db';
import type { Role } from '@rezervate/domain';
import type { Email } from '@rezervate/integrations';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { buildServer } from '../server.ts';

const PASSWORD = 'an example passphrase';
// New addresses in each run, because Redis keeps counts for some minutes.
const RUN = randomBytes(4).toString('hex');
const email = (name: string) => `${name}-${RUN}@example.test`;
const MINUTE = 60 * 1000;

describe('second code', () => {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let server: ReturnType<typeof buildServer>;
  let clock = new Date();
  const sent: Email[] = [];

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
    for (const name of ['app', 'mail', 'late', 'guess', 'half', 'twice', 'race', 'abandon']) await add(name, 'owner');

    server = buildServer({
      version: 'test',
      checks: [],
      staff: {
        pool: database.pool,
        redis,
        baseDomain: 'rezervate.test',
        keys: readKeys(`1:${randomBytes(32).toString('base64')}`),
        send: async (message) => {
          sent.push(message);
        },
        webUrl: 'https://rezervate.test',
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

  const post = (url: string, cookie: string | null, payload: object = {}, host = 'hotel-a.rezervate.test') =>
    server.inject({ method: 'POST', url, headers: { host, ...(cookie ? { cookie } : {}) }, payload });
  const second = (cookie: string, payload: object) => post('/admin/auth/second-factor', cookie, payload);
  const me = (cookie: string) =>
    server.inject({ url: '/admin/me', headers: { host: 'hotel-a.rezervate.test', cookie } });

  const cookieOf = (response: Awaited<ReturnType<typeof post>>) =>
    String(response.headers['set-cookie']).split(';')[0] as string;

  /** Signs in with the password. Gives the answer and the cookie for the second step. */
  async function passwordStep(name: string) {
    const response = await post('/admin/auth/login', null, { login: email(name), password: PASSWORD });
    assert.equal(response.statusCode, 200);
    return { answer: response.json(), cookie: cookieOf(response), header: String(response.headers['set-cookie']) };
  }
  const answers = (response: Awaited<ReturnType<typeof post>>, status: number, code: string) => {
    assert.equal(response.statusCode, status);
    assert.deepEqual(response.json(), { code });
  };
  const emailedCode = (name: string) =>
    sent
      .filter((message) => message.to === email(name))
      .at(-1)
      ?.text.match(/\d{6}/)?.[0] as string;
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  const appCode = (secret: string) => totpCode(secret, totpCounter(clock));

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

  test('26.3.3 26.3.5 26.4.1 the password alone opens nothing until the second code is set up', async () => {
    const first = await passwordStep('half');
    assert.deepEqual(first.answer, { next: 'set_up_second_factor', methods: [], has_email: true });
    assert.match(first.header, /Max-Age=900;/);
    assert.equal((await me(first.cookie)).statusCode, 401);
    // The second step belongs to 1 business.
    const other = await post('/admin/auth/second-factor/setup', first.cookie, {}, 'hotel-b.rezervate.test');
    answers(other, 401, 'UNAUTHENTICATED');
    clock = new Date(clock.getTime() + 16 * MINUTE);
    answers(await post('/admin/auth/second-factor/setup', first.cookie), 401, 'UNAUTHENTICATED');
  });

  test('26.3.3 26.3.4 26.3.7 26.5.8 sets up a code app, and each code works 1 time', async () => {
    const first = await passwordStep('app');
    const setup = await post('/admin/auth/second-factor/setup', first.cookie);
    assert.equal(setup.statusCode, 200);
    const { secret, otpauth_url } = setup.json();
    assert.ok(otpauth_url.startsWith('otpauth://totp/Rezervate%3A'));
    assert.ok(decodeURIComponent(otpauth_url).includes(`hotel-a (${email('app')})`));
    assert.ok(otpauth_url.includes(`secret=${secret}&issuer=Rezervate`));
    const [stored] = await sql('SELECT totp_secret_enc FROM users WHERE email = $1', [email('app')]);
    assert.ok(stored.totp_secret_enc && !stored.totp_secret_enc.includes(secret));

    const enable = (code: string) => post('/admin/auth/second-factor/enable', first.cookie, { code });
    answers(await enable(wrong(appCode(secret))), 400, 'CODE_WRONG');
    const done = await enable(appCode(secret));
    assert.deepEqual(done.json(), { next: 'done' });
    assert.notEqual(cookieOf(done), first.cookie);
    assert.equal((await me(cookieOf(done))).statusCode, 200);
    // The cookie of the first step is of no use after the second code.
    assert.equal((await me(first.cookie)).statusCode, 401);
    answers(await enable(appCode(secret)), 401, 'UNAUTHENTICATED');
    assert.equal(sent.filter((message) => message.to === email('app')).length, 1);
    const log = await sql("SELECT 1 FROM message_logs WHERE template_key = 'M46' AND status = 'sent'");
    assert.equal(log.length, 1);

    const next = await passwordStep('app');
    assert.deepEqual(next.answer, { next: 'second_factor', methods: ['app'], has_email: true });
    // The password alone must not replace the app, and must not add a second way.
    answers(await post('/admin/auth/second-factor/setup', next.cookie), 409, 'STATE_NOT_ALLOWED');
    answers(await second(next.cookie, { method: 'email' }), 409, 'STATE_NOT_ALLOWED');
    // The code of the set up is used.
    answers(await second(next.cookie, { method: 'app', code: appCode(secret) }), 400, 'CODE_WRONG');
    clock = new Date(clock.getTime() + 30 * 1000);
    const inside = await second(next.cookie, { method: 'app', code: appCode(secret) });
    assert.deepEqual(inside.json(), { next: 'done' });
    // A person who is inside cannot use the second step.
    answers(await second(cookieOf(inside), { method: 'app', code: appCode(secret) }), 401, 'UNAUTHENTICATED');
  });

  test('26.3.4 2 set ups with the same code at once: only 1 counts', async () => {
    const first = await passwordStep('twice');
    const { secret } = (await post('/admin/auth/second-factor/setup', first.cookie)).json();
    const enable = () => post('/admin/auth/second-factor/enable', first.cookie, { code: appCode(secret) });
    const both = await Promise.all([enable(), enable()]);
    assert.equal(both.filter((response) => response.statusCode === 200).length, 1);
  });

  test('26.3.6 26.3.9 signs in with a code from an email, which works 1 time', async () => {
    const first = await passwordStep('mail');
    // Opening app setup and then choosing email clears the unused app secret.
    assert.equal((await post('/admin/auth/second-factor/setup', first.cookie)).statusCode, 200);
    const asked = await second(first.cookie, { method: 'email' });
    assert.deepEqual(asked.json(), { next: 'code_sent' });
    // A second request inside 60 seconds sends nothing.
    await second(first.cookie, { method: 'email' });
    assert.equal(sent.filter((message) => message.to === email('mail')).length, 1);
    const code = emailedCode('mail');
    const [token] = await sql('SELECT token_hash FROM auth_verification_tokens WHERE target_identifier = $1', [
      email('mail'),
    ]);
    assert.notEqual(token.token_hash, code);

    answers(await second(first.cookie, { method: 'email', code: wrong(code) }), 400, 'CODE_WRONG');
    const done = await second(first.cookie, { method: 'email', code });
    assert.deepEqual(done.json(), { next: 'done' });
    assert.equal((await me(cookieOf(done))).statusCode, 200);
    const [savedMail] = await sql('SELECT totp_secret_enc FROM users WHERE email = $1', [email('mail')]);
    assert.equal(savedMail.totp_secret_enc, null);

    const next = await passwordStep('mail');
    assert.deepEqual(next.answer, { next: 'second_factor', methods: ['email'], has_email: true });
    answers(await second(next.cookie, { method: 'email', code }), 400, 'CODE_EXPIRED');
    // Inside 60 seconds no email goes out, and no code still works. The answer does not say "sent".
    answers(await second(next.cookie, { method: 'email' }), 429, 'EMAIL_WAIT');
  });

  test('26.3.6 an email code ends after 10 minutes', async () => {
    const first = await passwordStep('late');
    await second(first.cookie, { method: 'email' });
    clock = new Date(clock.getTime() + 11 * MINUTE);
    answers(await second(first.cookie, { method: 'email', code: emailedCode('late') }), 400, 'CODE_EXPIRED');
  });

  test('26.3.8 stops after 5 wrong codes, also for the right code', async () => {
    const first = await passwordStep('guess');
    await second(first.cookie, { method: 'email' });
    const code = emailedCode('guess');
    for (let attempt = 0; attempt < 5; attempt++) {
      answers(await second(first.cookie, { method: 'email', code: wrong(code) }), 400, 'CODE_WRONG');
    }
    answers(await second(first.cookie, { method: 'email', code }), 429, 'TOO_MANY_ATTEMPTS');
    // A new password step does not give new tries.
    const again = await passwordStep('guess');
    answers(await second(again.cookie, { method: 'email', code }), 429, 'TOO_MANY_ATTEMPTS');
  });

  test('logout ends a step-one cookie so an abandoned setup cannot be finished', async () => {
    const first = await passwordStep('abandon');
    const out = await post('/admin/auth/logout', first.cookie);
    assert.equal(out.statusCode, 200);
    answers(await post('/admin/auth/second-factor/setup', first.cookie), 401, 'UNAUTHENTICATED');
  });

  test('a parallel /setup cannot overwrite the active secret once /enable wins', async () => {
    const first = await passwordStep('race');
    const secondTab = await passwordStep('race');
    const { secret } = (await post('/admin/auth/second-factor/setup', first.cookie)).json();
    const [enabled, raced] = await Promise.all([
      post('/admin/auth/second-factor/enable', first.cookie, { code: appCode(secret) }),
      post('/admin/auth/second-factor/setup', secondTab.cookie),
    ]);
    // Either enable won (so setup got 409 and secret stayed active) or setup ran first (so enable got 409).
    if (enabled.statusCode === 200) {
      answers(raced, 409, 'STATE_NOT_ALLOWED');
      clock = new Date(clock.getTime() + 30 * 1000);
      const next = await passwordStep('race');
      const ok = await second(next.cookie, { method: 'app', code: appCode(secret) });
      assert.equal(ok.statusCode, 200);
    } else {
      answers(enabled, 409, 'STATE_NOT_ALLOWED');
      assert.equal(raced.statusCode, 200);
    }
  });

  test('skipSecondCode lets local dev sign in directly without removing normal 2FA checks', async () => {
    const devServer = buildServer({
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
        skipSecondCode: true,
      },
    });
    await devServer.ready();
    try {
      const res = await devServer.inject({
        method: 'POST',
        url: '/admin/auth/login',
        headers: { host: 'hotel-a.rezervate.test' },
        payload: { login: email('abandon'), password: PASSWORD },
      });
      assert.equal(res.statusCode, 200);
      assert.equal(res.json().next, 'done');
      const cookie = String(res.headers['set-cookie']).split(';')[0] as string;
      const check = await devServer.inject({
        url: '/admin/me',
        headers: { host: 'hotel-a.rezervate.test', cookie },
      });
      assert.equal(check.statusCode, 200);
    } finally {
      await devServer.close();
    }
  });
});
