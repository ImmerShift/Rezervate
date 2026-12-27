// The Rezervate team makes a new business with its first hotel and owner (34.3.1).
import pg from 'pg';
import { hashPassword, temporaryPassword } from './password.ts';
import { parseHost } from './tenant.ts';

export interface NewHotel {
  /** The short name in the web address, such as "melati" for melati.rezervate.com. */
  business: string;
  hotel: string;
  owner: string;
  email: string;
}

/** Gives the temporary password of the owner. A new hotel is closed to guests (7.1.1). */
export async function createHotel(databaseUrl: string, input: NewHotel): Promise<string> {
  const business = input.business.trim().toLowerCase();
  const hotel = input.hotel.trim();
  const owner = input.owner.trim();
  const email = input.email.trim().toLowerCase();
  // The same rules as the web address, so that no hotel takes a name of the service.
  const address = parseHost(`${business}.x.test`, 'x.test');
  if (!/^[a-z0-9](-?[a-z0-9])*$/.test(business) || business.length > 63 || !address) {
    throw new Error('The short name can hold small letters, digits and single hyphens. Some names are taken.');
  }
  if (hotel.length < 2 || hotel.length > 160 || owner.length < 2 || owner.length > 120) {
    throw new Error('Write the hotel name and the name of the owner.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) throw new Error('Write a real email address.');

  const password = temporaryPassword();
  const stored = await hashPassword(password);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    // The row rules need the business number before the first row. A lookup by name is permitted.
    await client.query(`SELECT set_config('app.lookup_slug', $1, true)`, [business]);
    const taken = await client.query('SELECT 1 FROM accounts WHERE slug = $1', [business]);
    if (taken.rowCount) throw new Error('A business already uses this short name.');
    const next = await client.query<{ id: string }>(`SELECT nextval(pg_get_serial_sequence('accounts', 'id')) AS id`);
    const account = String(next.rows[0]?.id);
    await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [account]);
    await client.query('INSERT INTO accounts (id, slug, name) VALUES ($1, $2, $3)', [account, business, hotel]);
    await client.query(`INSERT INTO properties (account_id, code, name, slug) VALUES ($1, 'H1', $2, 'main')`, [
      account,
      hotel,
    ]);
    await client.query(
      `INSERT INTO users (account_id, name, email, role, password_hash, password_changed_at, must_change_password)
       VALUES ($1, $2, $3, 'owner', $4, NOW(), TRUE)`,
      [account, owner, email, stored],
    );
    await client.query(
      `INSERT INTO activity_logs (account_id, actor_type, action, subject_type, subject_id)
       VALUES ($1, 'team', 'hotel.created', 'account', $1)`,
      [account],
    );
    await client.query('COMMIT');
    return password;
  } finally {
    // Without a COMMIT, the end of the connection undoes each change.
    await client.end();
  }
}
