// For tests only: a new, empty database with all changes applied, removed at the end.
import { randomBytes } from 'node:crypto';
import { databaseUrl, readSettings } from '@rezervate/shared';
import pg from 'pg';
import { migrate } from './migrate.ts';
import { createPool } from './pool.ts';

export async function createTestDatabase() {
  const settings = readSettings({ DATABASE_URL: databaseUrl, DATABASE_MIGRATION_URL: databaseUrl });
  const name = `rezervate_test_${randomBytes(6).toString('hex')}`;
  const onDatabase = (url: string) => Object.assign(new URL(url), { pathname: `/${name}` }).toString();

  const run = async (statement: string) => {
    const client = new pg.Client({ connectionString: settings.DATABASE_MIGRATION_URL });
    await client.connect();
    try {
      await client.query(statement);
    } finally {
      await client.end();
    }
  };

  await run(`CREATE DATABASE ${name}`);
  await migrate(onDatabase(settings.DATABASE_MIGRATION_URL));

  const pool = createPool(onDatabase(settings.DATABASE_URL));
  const migrator = createPool(onDatabase(settings.DATABASE_MIGRATION_URL));

  /** Adds 1 invented business with 1 hotel and 1 owner without a password. The row rules also apply here, so the number is set first. */
  async function addBusiness(slug: string, customDomain: string | null = null) {
    const client = await migrator.connect();
    try {
      await client.query('BEGIN');
      const next = await client.query<{ id: string }>(`SELECT nextval(pg_get_serial_sequence('accounts', 'id')) AS id`);
      const accountId = Number(next.rows[0]?.id);
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
      await client.query('INSERT INTO accounts (id, slug, name, custom_domain) VALUES ($1, $2, $3, $4)', [
        accountId,
        slug,
        `Example ${slug}`,
        customDomain,
      ]);
      const hotel = await client.query<{ id: string }>(
        'INSERT INTO properties (account_id, code, name, slug) VALUES ($1, $2, $3, $4) RETURNING id',
        [accountId, 'H1', `Hotel ${slug}`, 'main'],
      );
      const owner = await client.query<{ id: string }>(
        'INSERT INTO users (account_id, name, email, role) VALUES ($1, $2, $3, $4) RETURNING id',
        [accountId, 'Example owner', `owner@${slug}.example.test`, 'owner'],
      );
      await client.query(
        `INSERT INTO user_sessions (id, account_id, user_id, password_sig, expires_at)
         VALUES ($1, $2, $3, 'none', NOW())`,
        [`example-${slug}`, accountId, owner.rows[0]?.id],
      );
      await client.query(`INSERT INTO user_photos (user_id, account_id, image) VALUES ($1, $2, '\\x00')`, [
        owner.rows[0]?.id,
        accountId,
      ]);
      await client.query(`INSERT INTO brand_logos (account_id, image) VALUES ($1, '\\x00')`, [accountId]);
      await client.query(
        `INSERT INTO guest_texts (account_id, property_id, kind, version, body) VALUES ($1, $2, 'terms', 1, '')`,
        [accountId, hotel.rows[0]?.id],
      );
      await client.query(
        "INSERT INTO terms_acceptances (account_id, version, accepted_by, body) VALUES ($1, $2, $3, 'x')",
        [accountId, 'example', owner.rows[0]?.id],
      );
      await client.query('INSERT INTO activity_logs (account_id, action, subject_type) VALUES ($1, $2, $3)', [
        accountId,
        'example.added',
        'user',
      ]);
      await client.query(
        `INSERT INTO auth_verification_tokens (account_id, guard_scope, purpose, target_identifier, token_hash, expires_at)
         VALUES ($1, 'staff', 'email_2fa', 'example', 'none', NOW())`,
        [accountId],
      );
      await client.query(
        `INSERT INTO message_logs (account_id, channel, recipient, status) VALUES ($1, 'email', $2, 'sent')`,
        [accountId, `owner@${slug}.example.test`],
      );
      await client.query('COMMIT');
      return { accountId, propertyId: Number(hotel.rows[0]?.id) };
    } finally {
      client.release();
    }
  }

  async function drop() {
    await pool.end();
    await migrator.end();
    await run(`DROP DATABASE ${name}`);
  }

  return { pool, migrator, migrationUrl: onDatabase(settings.DATABASE_MIGRATION_URL), addBusiness, drop };
}
