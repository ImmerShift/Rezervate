import { hashLinkSecret } from '@rezervate/db';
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

/**
 * The count of wrong tries of 1 person. `name` is the email, or the phone number of a person with no email,
 * so the 2 ways to sign in share 1 count. Redis holds a hash and no address.
 */
export const triesOf = (kind: 'signin' | 'me' | 'code' | 'email_verify' | 'paykeys', accountId: number, name: string) =>
  `${kind}:${accountId}:${hashLinkSecret(name)}`;

/** The name of a person for the counts. The database makes sure that 1 of the 2 is there. */
export const nameOf = (person: { email: string | null; phone: string | null }) =>
  (person.email ?? person.phone) as string;

export const clearTries = (redis: Redis, key: string) => redis.del(key);

/**
 * 26.3.9: at most 1 code email, and at most 1 password email, to an address in 60 seconds. The 2 kinds wait
 * separately. With 1 shared wait, a stranger who asks for password links could stop the code of a person.
 */
export const emailWait = (kind: 'code' | 'password' | 'paykeys', accountId: number, email: string) =>
  `mailwait:${kind}:${accountId}:${hashLinkSecret(email)}`;

/** True when an email may go out now. The next one then waits 60 seconds. */
export async function takeEmailTurn(redis: Redis, key: string): Promise<boolean> {
  return (await redis.set(key, '1', 'EX', 60, 'NX')) === 'OK';
}
