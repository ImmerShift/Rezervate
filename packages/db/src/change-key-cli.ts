import { databaseUrl, readSettings, SettingsError } from '@rezervate/shared';
import pg from 'pg';
import { changeKey, olderKeysCanGo } from './change-key.ts';
import { readKeys } from './encryption.ts';

try {
  // Give DATABASE_ADMIN_URL only for this run. Do not keep it in .env on a server.
  const { DATABASE_ADMIN_URL } = readSettings({ DATABASE_ADMIN_URL: databaseUrl });
  const keys = readKeys(process.env.ENCRYPTION_KEYS);
  const client = new pg.Client({ connectionString: DATABASE_ADMIN_URL });
  await client.connect();
  try {
    const result = await changeKey(client, keys);
    console.log(`Columns read: ${result.columns.join(', ') || 'none, no column is encrypted yet'}.`);
    console.log(`Sealed again with key ${keys.current}: ${result.changed}. Cannot open: ${result.unreadable}.`);
    for (const [number, count] of result.valuesByKey) console.log(`Key ${number}: ${count} values use it.`);
    if (!olderKeysCanGo(keys, result)) {
      console.log('Do not remove a key.');
      process.exitCode = 1;
    }
  } finally {
    await client.end();
  }
} catch (error) {
  // Only the message and the code. The other parts of a database error can hold values of a row.
  const { message, code } = error as Error & { code?: string };
  console.error(error instanceof SettingsError ? message : `${code ?? 'Error'}: ${message}`);
  process.exitCode = 1;
}
