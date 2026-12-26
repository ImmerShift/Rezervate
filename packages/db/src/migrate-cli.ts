import { databaseUrl, readSettings, SettingsError } from '@rezervate/shared';
import { migrate } from './migrate.ts';

try {
  const { DATABASE_MIGRATION_URL } = readSettings({ DATABASE_MIGRATION_URL: databaseUrl });
  const added = await migrate(DATABASE_MIGRATION_URL);
  console.log(added.length ? `Applied: ${added.join(', ')}` : 'The database is up to date.');
} catch (error) {
  console.error(error instanceof SettingsError ? error.message : error);
  process.exitCode = 1;
}
