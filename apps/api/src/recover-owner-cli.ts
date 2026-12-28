// `pnpm db:recover-owner <business> <email or phone> "<proof>" "<your name>"`, for the Rezervate team.
import { recoverOwner } from '@rezervate/db';
import { databaseUrl, readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';

const [business, owner, proof, by] = process.argv.slice(2);
if (!business || !owner || !proof || !by) {
  console.error('Use: pnpm db:recover-owner <business> <email or phone> "<proof>" "<your name>"');
  process.exit(1);
}
const { DATABASE_MIGRATION_URL: url, REDIS_URL: redis } = readSettings({
  DATABASE_MIGRATION_URL: databaseUrl,
  REDIS_URL: redisUrl.optional(),
});
const clearLockouts = redis
  ? async (keys: string[]) => {
      const client = new Redis(redis, { maxRetriesPerRequest: 1, retryStrategy: () => null, connectTimeout: 2000 });
      client.on('error', () => {});
      try {
        await client.del(...keys);
      } catch (error) {
        console.error(`Could not clear sign-in wait in Redis: ${(error as Error).message}`);
      } finally {
        client.disconnect();
      }
    }
  : undefined;

const password = await recoverOwner(url, { business, owner, proof, by }, clearLockouts);
if (!password) {
  console.error('No active owner of this business uses this email address or phone number. Nothing changed.');
  process.exit(1);
}
console.log(`Temporary password: ${password}`);
console.log('Give it to the owner only. They choose their own at the first sign in, and set up the second code again.');
console.log('Tell the owner and the IT person of the business that you did this.');
