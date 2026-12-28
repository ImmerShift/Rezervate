import { assertSafeDatabaseUser, createPool } from '@rezervate/db';
import { databaseUrl, readSettings, redisUrl, SettingsError } from '@rezervate/shared';
import { refreshRates } from './exchange-rates.ts';
import { startSystemQueue } from './system-queue.ts';

function settings() {
  try {
    return readSettings({ REDIS_URL: redisUrl, DATABASE_URL: databaseUrl });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const { REDIS_URL, DATABASE_URL } = settings();
const pool = createPool(DATABASE_URL);
try {
  await assertSafeDatabaseUser(pool);
} catch (error) {
  console.error(`The worker cannot start. ${(error as Error).message}`);
  process.exit(1);
}
const system = startSystemQueue(REDIS_URL, undefined, { 'exchange-rates': () => refreshRates(pool) });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void system.close().then(() => pool.end()));
}

// 1 test job at start shows that the queue works.
await system.queue.add('ping', {});
// 05:00 in Bali each day (7.3.9), and 1 time now, so a new server has rates at once.
await system.queue.upsertJobScheduler('exchange-rates', { pattern: '0 5 * * *', tz: 'Asia/Makassar' });
await system.queue.add('exchange-rates', {});
console.log('The worker started.');
