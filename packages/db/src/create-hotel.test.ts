import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createHotel } from './create-hotel.ts';
import { verifyPassword } from './password.ts';
import { createTestDatabase } from './testing.ts';

let database: Awaited<ReturnType<typeof createTestDatabase>>;

before(async () => {
  database = await createTestDatabase();
});
after(() => database.drop());

/** Reads as the business with this short name. */
async function rows(business: string, statement: string) {
  const client = await database.migrator.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.lookup_slug', $1, true)`, [business]);
    const [account] = (await client.query('SELECT id FROM accounts WHERE slug = $1', [business])).rows;
    await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [account.id]);
    return (await client.query(statement)).rows;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

test('34.3.1 7.1.1 the command makes a closed hotel and an owner who must change the password', async () => {
  const input = { business: 'Melati', hotel: 'Example Villa', owner: 'Made', email: 'Made@example.test' };
  const password = await createHotel(database.migrationUrl, input);

  const [hotel] = await rows('melati', 'SELECT name, onboarding_completed_at FROM properties');
  assert.deepEqual(hotel, { name: 'Example Villa', onboarding_completed_at: null });
  const [owner] = await rows('melati', 'SELECT email, role, password_hash, must_change_password FROM users');
  assert.equal(owner.email, 'made@example.test');
  assert.equal(owner.role, 'owner');
  assert.equal(owner.must_change_password, true);
  assert.equal(await verifyPassword(password, owner.password_hash), true);

  await assert.rejects(createHotel(database.migrationUrl, input), /already uses/);
  assert.equal((await rows('melati', 'SELECT 1 FROM users')).length, 1);
});

test('34.3.1 a name of the service, a bad address and a bad email make nothing', async () => {
  const good = { business: 'kamboja', hotel: 'Example Villa', owner: 'Made', email: 'made@example.test' };
  for (const business of ['admin', 'www', 'a b', 'a.b', '-a', 'x'.repeat(64)]) {
    await assert.rejects(createHotel(database.migrationUrl, { ...good, business }), /short name/, business);
  }
  await assert.rejects(createHotel(database.migrationUrl, { ...good, email: 'made' }), /email/);
  await assert.rejects(createHotel(database.migrationUrl, { ...good, hotel: ' ' }), /hotel name/);
});
