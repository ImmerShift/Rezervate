// For the Rezervate team, when an owner is locked out and the IT person of the business cannot help.
// Gives the owner a temporary password and removes the second code. Not yet in the SRS.
import { normalizePhone } from '@rezervate/domain';
import pg from 'pg';
import { hashLinkSecret } from './link-secret.ts';
import { hashPassword, temporaryPassword } from './password.ts';

export interface Recovery {
  /** The short name of the business in its web address. */
  business: string;
  /** The email address or phone number of the owner. */
  owner: string;
  /** How the team made sure that the person is the owner. No passwords, codes or guest data. */
  proof: string;
  /** The name of the team member. */
  by: string;
}

/** Gives the temporary password, or null when no active owner of that business uses the address or number. */
export async function recoverOwner(
  databaseUrl: string,
  { business, owner, proof, by }: Recovery,
  clearLockouts?: (keys: string[]) => Promise<void>,
) {
  if (!proof.trim() || !by.trim()) throw new Error('Write the proof and your name.');
  const slug = business.trim().toLowerCase();
  const password = temporaryPassword();
  const stored = await hashPassword(password);
  const login = owner.includes('@') ? owner.trim().toLowerCase() : normalizePhone(owner);

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  let lockouts: string[] = [];
  try {
    await client.query('BEGIN');
    // The row rules give 1 business by its name, and then only the rows of that business.
    await client.query(`SELECT set_config('app.lookup_slug', $1, true)`, [slug]);
    const account = (await client.query<{ id: string }>('SELECT id FROM accounts WHERE slug = $1', [slug])).rows[0];
    if (!account) return null;
    await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [account.id]);
    const found = await client.query<{ id: string; email: string | null; phone: string | null }>(
      `UPDATE users SET password_hash = $2, password_changed_at = NOW(), must_change_password = TRUE,
         totp_secret_enc = NULL, totp_enabled_at = NULL, totp_last_counter = NULL, email_2fa_enabled_at = NULL,
         updated_at = NOW()
       WHERE role = 'owner' AND is_active AND (email = $1 OR phone = $1)
       RETURNING id, email, phone`,
      [login, stored],
    );
    const user = found.rows[0];
    if (!user) return null;
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [user.id]);
    await client.query(
      `UPDATE auth_verification_tokens SET consumed_at = NOW()
       WHERE guard_scope = 'staff' AND target_identifier = $1 AND consumed_at IS NULL`,
      [user.email],
    );
    await client.query(
      `INSERT INTO activity_logs (account_id, actor_type, action, subject_type, subject_id, metadata_redacted)
       VALUES ($1, 'team', 'owner.recovered', 'user', $2, $3)`,
      [account.id, user.id, JSON.stringify({ by, proof })],
    );
    await client.query('COMMIT');
    const hashed = hashLinkSecret((user.email ?? user.phone) as string);
    lockouts = [`signin:${account.id}:${hashed}`, `code:${account.id}:${hashed}`];
  } finally {
    // Without a COMMIT, the end of the connection undoes each change.
    await client.end();
  }
  if (clearLockouts && lockouts.length) await clearLockouts(lockouts);
  return password;
}
