import { databaseUrl, readSettings, SettingsError } from '@rezervate/shared';
import pg from 'pg';
import { changeKey } from './change-key.ts';
import { readKeys } from './encryption.ts';

try {
  // Give DATABASE_ADMIN_URL only for this run. Do not keep it in .env on a server.
  const { DATABASE_ADMIN_URL } = readSettings({ DATABASE_ADMIN_URL: databaseUrl });
  const keys = readKeys(process.env.ENCRYPTION_KEYS);
  const client = new pg.Client({ connectionString: DATABASE_ADMIN_URL });
  await client.connect();
  try {
    const { changed, unreadable, valuesByKey } = await changeKey(client, keys);
    console.log(`Sealed again with key ${keys.current}: ${changed}. Cannot open: ${unreadable}.`);
    for (const [number, count] of valuesByKey) console.log(`Key ${number}: ${count} values use it.`);
    if (unreadable) process.exitCode = 1;
  } finally {
    await client.end();
  }
} catch (error) {
  console.error(error instanceof SettingsError ? error.message : error);
  process.exitCode = 1;
}
