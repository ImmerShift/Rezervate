import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

export const migrationsFolder = path.join(import.meta.dirname, '../migrations');

// Any fixed number. It stops 2 releases from changing the database at the same time.
const LOCK_KEY = 740_221_001;

/** Runs the new files of the folder. Returns their names. */
export async function migrate(connectionString: string, folder = migrationsFolder): Promise<string[]> {
  const files = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        checksum   CHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
    const done = await client.query<{ name: string; checksum: string }>(
      'SELECT name, checksum FROM schema_migrations ORDER BY name',
    );
    const applied = new Map(done.rows.map((row) => [row.name, row.checksum]));

    const gone = [...applied.keys()].filter((name) => !files.includes(name));
    if (gone.length) throw new Error(`Database change files that already ran are missing: ${gone.join(', ')}`);

    const last = done.rows.at(-1)?.name ?? '';
    const added: string[] = [];
    for (const name of files) {
      const sql = await readFile(path.join(folder, name), 'utf8');
      // Windows can change line ends. That must not look like an edit.
      const checksum = createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
      const previous = applied.get(name);
      if (previous !== undefined) {
        if (previous !== checksum) throw new Error(`${name} already ran and was edited. Add a new file.`);
        continue;
      }
      if (name < last) throw new Error(`${name} sorts before ${last}, which already ran. Give it a later number.`);

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`${name} failed: ${(error as Error).message}`, { cause: error });
      }
      added.push(name);
    }
    return added;
  } finally {
    // The end of the connection also releases the lock.
    await client.end();
  }
}
