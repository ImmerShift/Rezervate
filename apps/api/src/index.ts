import { assertSafeDatabaseUser, createPool, pingDatabase, readKeys } from '@rezervate/db';
import {
  createHttpEmailProvider,
  createLocalFileStore,
  createOutbox,
  createTurnstileVerifier,
  type SendEmail,
} from '@rezervate/integrations';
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
      // The address of the website, for the links in emails.
      WEB_URL: z.url().default('http://localhost:3000'),
      ENCRYPTION_KEYS: z.string(),
      // Optional dedicated HMAC secret for booking private links (4.1.2).
      LINK_SIGNING_KEY: z.string().optional(),
      // A folder that receives each email as a file. For your own computer.
      MAIL_OUTBOX: z.string().optional(),
      EMAIL_PROVIDER_URL: z.url().optional(),
      EMAIL_PROVIDER_API_KEY: z.string().optional(),
      EMAIL_FROM_ADDRESS: z.string().optional(),
      // The folder of the hotel photos.
      // shortcut: a folder on this computer, use cloud storage when there is more than 1 server.
      FILE_DIR: z.string().default('.data/files'),
      // shortcut: local-only flag to skip OTP while building other screens, remove in the final phase.
      DEV_SKIP_SECOND_CODE: z.enum(['true', 'false']).optional(),
      TURNSTILE_SECRET_KEY: z.string().optional(),
      TURNSTILE_SITE_KEY: z.string().optional(),
      GOOGLE_CLIENT_ID: z.string().optional(),
    });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const config = settings();
const skipSecondCode = config.DEV_SKIP_SECOND_CODE === 'true';
const localDb = ['localhost', '127.0.0.1'].includes(new URL(config.DATABASE_URL).hostname);
if (skipSecondCode && (config.BASE_DOMAIN !== 'localhost' || !localDb)) {
  console.error('The server cannot start. DEV_SKIP_SECOND_CODE works only on localhost with a local database.');
  process.exit(1);
}
const keys = readKeys(config.ENCRYPTION_KEYS);
// shortcut: without the folder, no email goes out and an email code fails. Build file 10 adds the provider.
const noEmail: SendEmail = async () => {
  throw new Error('No email provider is set.');
};
const send =
  config.EMAIL_PROVIDER_URL && config.EMAIL_PROVIDER_API_KEY && config.EMAIL_FROM_ADDRESS
    ? createHttpEmailProvider({
        endpoint: config.EMAIL_PROVIDER_URL,
        apiKey: config.EMAIL_PROVIDER_API_KEY,
        fromAddress: config.EMAIL_FROM_ADDRESS,
      })
    : config.MAIL_OUTBOX
      ? createOutbox(config.MAIL_OUTBOX)
      : noEmail;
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
  staff: {
    pool,
    redis,
    baseDomain: config.BASE_DOMAIN,
    keys,
    linkSigningKey: config.LINK_SIGNING_KEY,
    send,
    webUrl: config.WEB_URL,
    files: createLocalFileStore(config.FILE_DIR),
    skipSecondCode,
    verifyTurnstile: createTurnstileVerifier(config.TURNSTILE_SECRET_KEY, config.BASE_DOMAIN === 'localhost'),
    turnstileSiteKey: config.TURNSTILE_SITE_KEY ?? null,
    googleClientId: config.GOOGLE_CLIENT_ID ?? null,
  },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await server.close();
    await pool.end();
    redis.disconnect();
  });
}

await server.listen({ host: config.API_HOST, port: config.API_PORT });
