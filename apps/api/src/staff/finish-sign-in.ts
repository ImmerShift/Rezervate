// The last step of each sign in: a new session, the time of the sign in and a record of it (26.5.6).
import { activityLogs, type Transaction, users } from '@rezervate/db';
import { eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import {
  endSession,
  readCookie,
  SECOND_CODE_LIFE_MS,
  SESSION_LIFE_MS,
  sessionCookie,
  startSession,
} from './sessions.ts';

type User = typeof users.$inferSelect;

/** The header of a sender can hold any text. Only an address goes into the database. */
const ipAddress = z.union([z.ipv4(), z.ipv6()]).nullable().catch(null);
const addressOf = (request: FastifyRequest) => ipAddress.parse(request.ip);

/**
 * Locks the row of the person and gives it, or null when the password, the role or the switch changed
 * since `user` was read. A password check takes long, and a change in that time must win (26.5.2, 26.5.3).
 */
export async function lockUnchanged(tx: Transaction, user: User): Promise<User | null> {
  const [current] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
  const same = current?.isActive && current.role === user.role && current.passwordHash === user.passwordHash;
  return same ? (current as User) : null;
}

/** `userId` did the action. `subjectId` is the account that changed. */
export async function record(
  tx: Transaction,
  request: FastifyRequest,
  userId: number,
  action: string,
  subjectId = userId,
  subjectType = 'user',
) {
  await tx.insert(activityLogs).values({
    accountId: request.accountId as number,
    actorUserId: userId,
    action,
    subjectType,
    subjectId,
    ipAddress: addressOf(request),
  });
}

/** `complete` is false when the second code is still missing. */
export async function openSession(
  tx: Transaction,
  request: FastifyRequest,
  reply: FastifyReply,
  user: User,
  { complete, now }: { complete: boolean; now: Date },
) {
  // The value of the cookie changes at each step, so a value that someone planted is of no use.
  const before = readCookie(request.headers.cookie);
  if (before) await endSession(tx, before);
  if (complete) {
    await tx.update(users).set({ lastLoginAt: now }).where(eq(users.id, user.id));
    await record(tx, request, user.id, 'staff.signed_in');
  }
  const value = await startSession(tx, {
    accountId: request.accountId as number,
    userId: user.id,
    passwordHash: user.passwordHash as string,
    complete,
    ipAddress: addressOf(request),
    userAgent: request.headers['user-agent'],
    now,
  });
  reply.header('set-cookie', sessionCookie(value, complete ? SESSION_LIFE_MS : SECOND_CODE_LIFE_MS));
}
