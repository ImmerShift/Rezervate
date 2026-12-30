import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { SettingsError } from '@rezervate/shared';
import { changeKey, ENCRYPTED_COLUMNS, olderKeysCanGo } from './change-key.ts';
import { openValue, readKeys, sealValue, UnreadableValueError } from './encryption.ts';
import { createLinkSecret, matchesLinkSecret } from './link-secret.ts';
import { createTestDatabase } from './testing.ts';

const newKey = () => randomBytes(32).toString('base64');
const [first, second] = [newKey(), newKey()];
const oldKeys = readKeys(`1:${first}`);
const bothKeys = readKeys(`1:${first},2:${second}`);
const onlyNewKey = readKeys(`2:${second}`);
const place = { table: 'vault', column: 'value_enc', accountId: 1, rowId: 1 };
const quiet = () => {};

describe('encrypted fields', () => {
  test('24.3.7 a value records its key and hides the content', () => {
    const sealed = sealValue(oldKeys, 'door code 4829', place);
    assert.match(sealed, /^v1:/);
    assert.doesNotMatch(sealed, /4829/);
    assert.notEqual(sealed, sealValue(oldKeys, 'door code 4829', place), 'the same text must not look the same');
    assert.equal(openValue(bothKeys, sealed, place), 'door code 4829');
  });

  test('24.3.9 a value that cannot open alerts the team and says so', () => {
    const sealed = sealValue(oldKeys, 'x', place);
    const alerts: string[] = [];
    const open = (keys: typeof oldKeys, value: string, where = place) =>
      openValue(keys, value, where, (error) => alerts.push(error.message));

    assert.throws(() => open(onlyNewKey, sealed), UnreadableValueError);
    const [version, iv, tag, data] = sealed.split(':') as [string, string, string, string];
    const changed = Buffer.from(data, 'base64url');
    changed[0] = (changed[0] as number) ^ 1;
    assert.throws(() => open(oldKeys, [version, iv, tag, changed.toString('base64url')].join(':')), {
      code: 'VALUE_UNREADABLE',
    });
    // A shorter tag would be much easier to guess.
    const short = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url');
    assert.throws(() => open(oldKeys, [version, iv, short, data].join(':')), UnreadableValueError);
    assert.throws(() => open(oldKeys, 'plain text'), UnreadableValueError);
    // A value copied to another business or column must not open.
    assert.throws(() => open(oldKeys, sealed, { ...place, accountId: 2 }), UnreadableValueError);
    assert.throws(() => open(oldKeys, sealed, { ...place, column: 'other_enc' }), UnreadableValueError);
    assert.throws(() => open(oldKeys, sealed, { ...place, rowId: 2 }), UnreadableValueError);
    assert.equal(alerts.length, 7);
    assert.ok(!alerts.join().includes(first));
  });

  test('24.3.3 refuses keys that are missing, short or used two times, and never shows them', () => {
    for (const setting of [
      undefined,
      '',
      '1:short',
      `0:${first}`,
      `1:${first},1:${second}`,
      `1:${first},2:${first}`,
      first,
    ]) {
      assert.throws(
        () => readKeys(setting),
        (error: Error) => error instanceof SettingsError && !error.message.includes(first),
        String(setting),
      );
    }
  });

  test('24.3.5, 24.3.6 the database keeps only the hash of a long random link secret', () => {
    const one = createLinkSecret();
    const two = createLinkSecret();
    assert.notEqual(one.secret, two.secret);
    assert.equal(Buffer.from(one.secret, 'base64url').length, 32);
    assert.ok(!one.hash.includes(one.secret));
    assert.ok(matchesLinkSecret(one.secret, one.hash));
    assert.ok(!matchesLinkSecret(two.secret, one.hash));
    assert.ok(!matchesLinkSecret(one.secret, ''));
  });
});

describe('change of the encryption key', () => {
  const vault = [{ table: 'vault', column: 'value_enc' }];
  let database: Awaited<ReturnType<typeof createTestDatabase>>;

  before(async () => {
    database = await createTestDatabase();
    // A table of this test only, without row rules, so the test user sees each row.
    await database.migrator.query('CREATE TABLE vault (id INT PRIMARY KEY, account_id INT, value_enc TEXT)');
    for (let id = 1; id <= 1000; id++) {
      const sealed = sealValue(oldKeys, `secret ${id}`, { ...place, accountId: id % 3, rowId: id });
      await database.migrator.query('INSERT INTO vault VALUES ($1, $2, $3)', [id, id % 3, sealed]);
    }
  });
  after(() => database.drop());

  const run = async (...args: Parameters<typeof changeKey> extends [unknown, ...infer Rest] ? Rest : never) => {
    const client = await database.migrator.connect();
    try {
      return await changeKey(client, ...args);
    } finally {
      client.release();
    }
  };

  const allOpen = async (keys: typeof oldKeys) => {
    const { rows } = await database.migrator.query('SELECT * FROM vault ORDER BY id');
    for (const row of rows) {
      const where = { ...place, accountId: row.account_id, rowId: row.id };
      assert.equal(openValue(keys, row.value_enc, where, quiet), `secret ${row.id}`);
    }
    return rows.length;
  };

  test('24.3.8 continues after a stop half way, and 24.3.4 loses no data', async () => {
    let batches = 0;
    const stop = async () => {
      if (++batches === 5) throw new Error('stopped');
    };
    await assert.rejects(run(bothKeys, vault, { afterBatch: stop }), /stopped/);
    assert.equal(await allOpen(bothKeys), 1000);

    const result = await run(bothKeys, vault);
    assert.equal(result.changed, 500);
    assert.deepEqual(
      [...result.valuesByKey],
      [
        [1, 0],
        [2, 1000],
      ],
    );
    // Now the old key can go.
    assert.ok(olderKeysCanGo(bothKeys, result));
    assert.equal(await allOpen(onlyNewKey), 1000);
  });

  const seal = (keys: typeof oldKeys, id: number) =>
    database.migrator.query('UPDATE vault SET value_enc = $1 WHERE id = $2', [
      sealValue(keys, `secret ${id}`, { ...place, accountId: id % 3, rowId: id }),
      id,
    ]);

  test('24.3.8 reports a key that values still use, so the team keeps it', async () => {
    await seal(oldKeys, 1);
    const result = await run(onlyNewKey, vault);
    assert.equal(result.unreadable, 1);
    assert.equal(result.valuesByKey.get(1), 1);
    assert.ok(!olderKeysCanGo(onlyNewKey, result));
    await seal(bothKeys, 1);
  });

  test('24.3.9 finds a value that names the current key but does not open with it', async () => {
    await seal(readKeys(`2:${newKey()}`), 2);
    const result = await run(bothKeys, vault);
    assert.equal(result.unreadable, 1);
    assert.ok(!olderKeysCanGo(bothKeys, result));
    await seal(bothKeys, 2);
  });

  test('24.3.4 keeps a value that someone saves while the key changes', async () => {
    await seal(oldKeys, 3);
    const client = await database.migrator.connect();
    let saved = false;
    // Saves a new content between the read and the write of the tool.
    const busy = {
      query: async (text: string, values?: unknown[]) => {
        const answer = await client.query(text, values);
        if (!saved && text.includes('starts_with')) {
          saved = true;
          await database.migrator.query('UPDATE vault SET value_enc = $1 WHERE id = 3', [
            sealValue(bothKeys, 'newer content', { ...place, accountId: 0, rowId: 3 }),
          ]);
        }
        return answer;
      },
    };
    try {
      await changeKey(busy as unknown as typeof client, bothKeys, vault);
    } finally {
      client.release();
    }
    const { rows } = await database.migrator.query('SELECT value_enc FROM vault WHERE id = 3');
    assert.equal(openValue(bothKeys, rows[0].value_enc, { ...place, accountId: 0, rowId: 3 }, quiet), 'newer content');
    await seal(bothKeys, 3);
  });

  test('refuses a database user that cannot see each row', async () => {
    await assert.rejects(run(bothKeys, [{ table: 'accounts', column: 'name' }]), /Use the database administrator/);
  });

  test('24.3.2 each column for a secret is encrypted or hashed, and each encrypted column can change its key', async () => {
    const { rows } = await database.migrator.query<{ table: string; column: string }>(`
      SELECT table_name AS table, column_name AS column FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name <> 'vault'`);
    const secretName =
      /(password|secret|token|(api|private|server|client|access)_key|door_code|wifi|safe_instructions|totp|id_number|passport)/;
    // These names match the pattern. They hold a time, a counter, a yes or no, or a SHA-256 value.
    const notSecret = new Set([
      'users.password_changed_at',
      'users.must_change_password',
      'users.totp_enabled_at',
      'users.totp_last_counter',
      'user_sessions.password_sig',
      'guest_users.password_changed_at',
      'guest_sessions.password_sig',
    ]);
    const open = rows.filter(
      (c) => secretName.test(c.column) && !/(_enc|_hash)$/.test(c.column) && !notSecret.has(`${c.table}.${c.column}`),
    );
    assert.deepEqual(open, []);
    const missing = rows.filter(
      (c) => c.column.endsWith('_enc') && !ENCRYPTED_COLUMNS.some((e) => e.table === c.table && e.column === c.column),
    );
    assert.deepEqual(missing, [], 'add the column to ENCRYPTED_COLUMNS');
  });
});
