import pg from 'pg';

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
  // Without this listener, a database restart stops the whole program.
  pool.on('error', (error) => console.error(`Database connection lost: ${error.message}`));
  return pool;
}

export async function pingDatabase(pool: pg.Pool): Promise<void> {
  await pool.query('SELECT 1');
}
