// 5 tries, then 15 minutes without a try (26.3.6). Redis holds the count, so each server sees it.
import type { Redis } from 'ioredis';

const TRIES = 5;
const WAIT_SECONDS = 15 * 60;

/** Counts 1 try before the check, so tries that run at the same time cannot pass the limit. */
export async function takeTry(redis: Redis, key: string): Promise<boolean> {
  const replies = await redis.multi().incr(key).expire(key, WAIT_SECONDS, 'NX').exec();
  const [error, count] = replies?.[0] ?? [new Error('No answer from Redis')];
  if (error) throw error;
  // The 15 minutes start again at the 5th try.
  if (count === TRIES) await redis.expire(key, WAIT_SECONDS);
  return (count as number) <= TRIES;
}

export const clearTries = (redis: Redis, key: string) => redis.del(key);
