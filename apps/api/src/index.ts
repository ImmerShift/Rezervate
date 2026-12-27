import { assertSafeDatabaseUser, createPool, pingDatabase } from '@rezervate/db';
import { databaseUrl, port, readSettings, redisUrl, SettingsError } from '@rezervate/shared';
import { Redis } from 'ioredis';
import * as z from 'zod';
import { buildServer } from './server.ts';

function settings() {
  try {
    return readSettings({
      DATABASE_URL: databaseUrl,
      REDIS_URL: redisUrl,
      API_HOST: z.string().default('127.0.0.1'),
      API_PORT: port.default(3001),
      APP_VERSION: z.string().default('dev'),
      // A hotel has the address <its name>.<this value>.
      BASE_DOMAIN: z.string().toLowerCase().default('localhost'),
    });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const config = settings();
const pool = createPool(config.DATABASE_URL);
try {
  await assertSafeDatabaseUser(pool);
} catch (error) {
  console.error(`The server cannot start. ${(error as Error).message}`);
  process.exit(1);
}
const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
redis.on('error', (error) => console.error(`Redis connection lost: ${error.message}`));

const server = buildServer({
  version: config.APP_VERSION,
  checks: [() => pingDatabase(pool), () => redis.ping()],
  logger: true,
  staff: { pool, redis, baseDomain: config.BASE_DOMAIN },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await server.close();
    await pool.end();
    redis.disconnect();
  });
}

await server.listen({ host: config.API_HOST, port: config.API_PORT });
