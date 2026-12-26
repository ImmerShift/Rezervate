import { databaseUrl, readSettings, SettingsError } from '@rezervate/shared';
import { migrate } from './migrate.ts';

try {
  const { DATABASE_MIGRATION_URL } = readSettings({ DATABASE_MIGRATION_URL: databaseUrl });
  const added = await migrate(DATABASE_MIGRATION_URL);
  console.log(added.length ? `Applied: ${added.join(', ')}` : 'The database is up to date.');
} catch (error) {
  // Only the message. The other parts of a database error can hold values of a row.
  console.error(error instanceof SettingsError ? error.message : (error as Error).message);
  process.exitCode = 1;
}
