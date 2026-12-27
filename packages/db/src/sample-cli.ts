// `pnpm db:sample`: an invented hotel with 3 staff accounts, to try the screens on your own computer.
// It prints a new password each time. The password is not saved anywhere else.
import { randomBytes } from 'node:crypto';
import { databaseUrl, readSettings } from '@rezervate/shared';
import pg from 'pg';
import { hashPassword } from './password.ts';

const { DATABASE_MIGRATION_URL: url } = readSettings({ DATABASE_MIGRATION_URL: databaseUrl });
if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
  console.error('This command runs only with a database on your own computer.');
  process.exit(1);
}

const STAFF = [
  ['Made', 'made@example.test', 'owner'],
  ['Wayan', 'wayan@example.test', 'reservations'],
  ['Putu', 'putu@example.test', 'accountant'],
] as const;

const password = randomBytes(12).toString('base64url');
const stored = await hashPassword(password);
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('BEGIN');
  // The row rules need the business number before the first row. A lookup by name is permitted.
  await client.query(`SELECT set_config('app.lookup_slug', 'sample', true)`);
  const found = await client.query<{ id: string }>(`SELECT id FROM accounts WHERE slug = 'sample'`);
  const next =
    found.rows[0] ?? (await client.query(`SELECT nextval(pg_get_serial_sequence('accounts', 'id')) AS id`)).rows[0];
  const account = Number(next?.id);
  await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(account)]);
  if (found.rows.length === 0) {
    await client.query(`INSERT INTO accounts (id, slug, name) VALUES ($1, 'sample', 'Example Villas')`, [account]);
    await client.query(
      `INSERT INTO properties (account_id, code, name, slug) VALUES ($1, 'EV', 'Example Villas', 'main')`,
      [account],
    );
  }
  for (const [name, email, role] of STAFF) {
    await client.query(
      `INSERT INTO users (account_id, name, email, role, password_hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (account_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash, is_active = TRUE`,
      [account, name, email, role, stored],
    );
  }
  await client.query('COMMIT');
} finally {
  await client.end();
}

console.log(`Sign in at http://sample.localhost:3000/admin with 1 of these emails:`);
for (const [, email, role] of STAFF) console.log(`  ${email} (${role})`);
console.log(`Password for all of them: ${password}`);
