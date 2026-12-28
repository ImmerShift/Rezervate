import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { hashLinkSecret } from './link-secret.ts';
import { verifyPassword } from './password.ts';
import { recoverOwner } from './recover-owner.ts';
import { createTestDatabase } from './testing.ts';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let account = 0;

async function rows(statement: string) {
  const client = await database.migrator.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(account)]);
    const result = await client.query(statement);
    await client.query('COMMIT');
    return result.rows;
  } finally {
    client.release();
  }
}

before(async () => {
  database = await createTestDatabase();
  account = (await database.addBusiness('hotel-a')).accountId;
  await database.addBusiness('hotel-b');
  await rows('UPDATE users SET email_2fa_enabled_at = NOW()');
});
after(() => database.drop());

test('the team gets an owner back in, trims the business name, clears lockouts and leaves proof', async () => {
  const cleared: string[] = [];
  const clearLockouts = async (keys: string[]) => {
    cleared.push(...keys);
  };
  const request = {
    business: ' HOTEL-A ',
    owner: 'owner@hotel-a.example.test',
    proof: 'Video call',
    by: 'Team member',
  };
  // An address of a different business changes nothing.
  assert.equal(await recoverOwner(database.migrationUrl, { ...request, business: 'hotel-b' }, clearLockouts), null);
  assert.deepEqual(cleared, []);
  await assert.rejects(recoverOwner(database.migrationUrl, { ...request, proof: ' ' }, clearLockouts));

  const password = await recoverOwner(database.migrationUrl, request, clearLockouts);
  assert.ok(password);
  const [owner] = await rows('SELECT * FROM users');
  assert.equal(await verifyPassword(password, owner.password_hash), true);
  assert.equal(owner.must_change_password, true);
  assert.equal(owner.email_2fa_enabled_at, null);
  assert.equal((await rows('SELECT 1 FROM user_sessions')).length, 0);
  const [record] = await rows(`SELECT * FROM activity_logs WHERE action = 'owner.recovered'`);
  assert.equal(record.actor_type, 'team');
  assert.deepEqual(record.metadata_redacted, { by: 'Team member', proof: 'Video call' });
  const hashed = hashLinkSecret('owner@hotel-a.example.test');
  assert.deepEqual(cleared, [`signin:${account}:${hashed}`, `code:${account}:${hashed}`]);
});
