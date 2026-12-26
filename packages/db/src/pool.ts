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

/** The row rules do not apply to a database administrator. A program must never run as one. */
export async function assertSafeDatabaseUser(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query<{ unsafe: boolean }>(`
    SELECT rolsuper OR rolbypassrls
        OR EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user) AS unsafe
    FROM pg_roles WHERE rolname = current_user`);
  if (rows[0]?.unsafe !== false) {
    throw new Error('DATABASE_URL uses a database user that can pass the row rules. Use rezervate_app.');
  }
}
