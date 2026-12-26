import pg from 'pg';

export type Pool = pg.Pool;

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  // Without this listener, a database restart stops the whole program.
  pool.on('error', (error) => console.error(`Database connection lost: ${error.message}`));
  return pool;
}

export async function pingDatabase(pool: pg.Pool): Promise<void> {
  await pool.query('SELECT 1');
}

/**
 * True when the role can pass the row rules, itself or through a role that it is a member of.
 * A table owner can switch the rules off, so ownership counts too.
 */
export async function canPassRowRules(pool: pg.Pool, role: string): Promise<boolean> {
  const { rows } = await pool.query<{ unsafe: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM pg_roles r
       WHERE pg_has_role($1::name, r.oid, 'MEMBER')
         AND (r.rolsuper OR r.rolbypassrls
              OR EXISTS (SELECT 1 FROM pg_tables t WHERE t.schemaname = 'public' AND t.tableowner = r.rolname))
     ) AS unsafe`,
    [role],
  );
  return rows[0]?.unsafe !== false;
}

/** The row rules do not apply to a database administrator. A program must never run as one. */
export async function assertSafeDatabaseUser(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query<{ role: string }>('SELECT current_user AS role');
  if (!rows[0] || (await canPassRowRules(pool, rows[0].role))) {
    throw new Error('DATABASE_URL uses a database user that can pass the row rules. Use rezervate_app.');
  }
}
