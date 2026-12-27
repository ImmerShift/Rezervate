// The last step of each sign in: a new session, the time of the sign in and a record of it (26.5.6).
import { activityLogs, type Transaction, users } from '@rezervate/db';
import { eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  endSession,
  readCookie,
  SECOND_CODE_LIFE_MS,
  SESSION_LIFE_MS,
  sessionCookie,
  startSession,
} from './sessions.ts';

type User = typeof users.$inferSelect;

/** `userId` did the action. `subjectId` is the account that changed. */
export async function record(
  tx: Transaction,
  request: FastifyRequest,
  userId: number,
  action: string,
  subjectId = userId,
) {
  await tx.insert(activityLogs).values({
    accountId: request.accountId as number,
    actorUserId: userId,
    action,
    subjectType: 'user',
    subjectId,
    ipAddress: request.ip,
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
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
    now,
  });
  reply.header('set-cookie', sessionCookie(value, complete ? SESSION_LIFE_MS : SECOND_CODE_LIFE_MS));
}
