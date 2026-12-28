// A person adds or changes the own email address. The address counts only after the person types the code
// that went to it, so a typing mistake cannot send password links to a stranger.
import { randomInt } from 'node:crypto';
import {
  accounts,
  authTokens,
  hashLinkSecret,
  matchesLinkSecret,
  type Pool,
  users,
  verifyPassword,
  withAccount,
} from '@rezervate/db';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { isDuplicate } from '../hotel/shared.ts';
import { changeEmail } from './change-email.ts';
import { record } from './finish-sign-in.ts';
import { endLinks } from './password-links.ts';
import { requireStaff, type Staff } from './require-staff.ts';
import { sendStaffEmail } from './staff-email.ts';
import { clearTries, emailWait, nameOf, takeEmailTurn, takeTry, triesOf } from './try-limit.ts';

const CODE_LIFE_MS = 10 * 60 * 1000;
const WRONG_TRIES = 5;

const address = z.string().trim().toLowerCase().max(190).pipe(z.email());
const askBody = z.object({ email: address, current_password: z.string().max(200) });
const confirmBody = z.object({ email: address, code: z.string().regex(/^\d{6}$/) });

interface Deps {
  pool: Pool;
  redis: Redis;
  send: SendEmail;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function emailRoutes(server: FastifyInstance, { pool, redis, send, hotel, now }: Deps) {
  const signedIn = [hotel, requireStaff(pool, 'changeOwnAccount', now)];
  const codes = (userId: number) =>
    and(
      eq(authTokens.guardScope, 'staff'),
      eq(authTokens.purpose, 'email_verify'),
      eq(authTokens.target, String(userId)),
      isNull(authTokens.consumedAt),
    );
  const taken = async (accountId: number, email: string, userId: number) => {
    const [other] = await withAccount(pool, accountId, (tx) =>
      tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, userId))),
    );
    return Boolean(other);
  };

  server.post('/admin/me/email', { preHandler: signedIn }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const { email, current_password: password } = askBody.parse(request.body);
    const tries = triesOf('me', accountId, nameOf(staff));
    if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });
    const [user] = await withAccount(pool, accountId, (tx) =>
      tx.select().from(users).where(eq(users.id, staff.userId)),
    );
    if (!(await verifyPassword(password, user?.passwordHash as string))) {
      return reply.code(401).send({ code: ERROR_CODES.loginFailed });
    }
    await clearTries(redis, tries);
    if (await taken(accountId, email, staff.userId)) return reply.code(409).send({ code: ERROR_CODES.emailInUse });
    if (!(await takeEmailTurn(redis, emailWait('code', accountId, email)))) {
      return reply.code(429).send({ code: ERROR_CODES.emailWait });
    }

    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const time = now();
    await withAccount(pool, accountId, async (tx) => {
      await tx.update(authTokens).set({ consumedAt: time }).where(codes(staff.userId));
      await tx.insert(authTokens).values({
        accountId,
        guardScope: 'staff',
        purpose: 'email_verify',
        target: String(staff.userId),
        // The code proves 1 address only.
        tokenHash: hashLinkSecret(`${email}:${code}`),
        expiresAt: new Date(time.getTime() + CODE_LIFE_MS),
      });
    });
    const words = messages(toLanguage(staff.locale)).email;
    await sendStaffEmail({ pool, send }, accountId, 'M11', {
      to: email,
      subject: words.confirmSubject,
      text: fill(words.confirmText, { code }),
    });
    return reply.send({ sent: true });
  });

  server.post('/admin/me/email/confirm', { preHandler: signedIn }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const { email, code } = confirmBody.parse(request.body);
    // Separate from 'me', so password-checked routes cannot reset email code tries.
    const tries = triesOf('email_verify', accountId, nameOf(staff));
    if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });
    const time = now();
    const result = await withAccount(pool, accountId, async (tx) => {
      const [other] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, staff.userId)));
      if (other) return ERROR_CODES.emailInUse;
      const [token] = await tx
        .select()
        .from(authTokens)
        .where(codes(staff.userId))
        .orderBy(desc(authTokens.id))
        .limit(1)
        .for('update');
      if (!token || token.expiresAt <= time) return ERROR_CODES.codeExpired;
      const right = matchesLinkSecret(`${email}:${code}`, token.tokenHash);
      const attempts = token.attempts + (right ? 0 : 1);
      await tx
        .update(authTokens)
        // A right code works 1 time. A code with 5 wrong tries closes.
        .set({ attempts, consumedAt: right || attempts >= WRONG_TRIES ? time : null })
        .where(eq(authTokens.id, token.id));
      if (!right) return ERROR_CODES.codeWrong;
      const [before] = await tx.select().from(users).where(eq(users.id, staff.userId)).for('update');
      if (!before) return ERROR_CODES.codeExpired;
      await tx.update(users).set({ email, emailVerifiedAt: time }).where(eq(users.id, staff.userId));
      // A link to the old address must not set the password of this account.
      if (before.email) await endLinks(tx, before.email, time);
      await record(tx, request, staff.userId, 'staff.email_changed');
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      return { before, timeZone: business?.timezone };
    }).catch((error: unknown) => {
      if (isDuplicate(error)) return ERROR_CODES.emailInUse;
      throw error;
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.emailInUse ? 409 : 400).send({ code: result });
    }
    await clearTries(redis, tries);
    // The old address hears about it.
    await changeEmail({ pool, send }, request, result.before, 'emailChanged', time, result.timeZone);
    return reply.send({ saved: true });
  });
}
