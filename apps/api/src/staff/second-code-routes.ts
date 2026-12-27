// The second code (26.3.3 to 26.3.8): requests B02, B07 and B08 of section 26.9.
import { randomInt } from 'node:crypto';
import {
  accounts,
  authTokens,
  createTotpSecret,
  hashLinkSecret,
  type Keys,
  matchesLinkSecret,
  matchTotp,
  openValue,
  type Pool,
  sealValue,
  type Transaction,
  users,
  withAccount,
} from '@rezervate/db';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { openSession, record } from './finish-sign-in.ts';
import { requireStepOne } from './require-staff.ts';
import { sendStaffEmail } from './staff-email.ts';
import { clearTries, takeTry } from './try-limit.ts';

const CODE_LIFE_MS = 10 * 60 * 1000;
const WRONG_TRIES = 5;

type User = typeof users.$inferSelect;

const code = z.string().regex(/^\d{6}$/);
const checkBody = z.object({ method: z.enum(['app', 'email']), code: code.optional() });
const enableBody = z.object({ code });

interface Deps {
  pool: Pool;
  redis: Redis;
  keys: Keys;
  send: SendEmail;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

const hasSecondCode = (user: User) => Boolean(user.totpEnabledAt || user.email2faEnabledAt);
const secretPlace = (user: User) => ({
  table: 'users',
  column: 'totp_secret_enc',
  accountId: user.accountId,
  rowId: user.id,
});

export function secondCodeRoutes(server: FastifyInstance, { pool, redis, keys, send, hotel, now }: Deps) {
  const stepOne = [hotel, requireStepOne(pool, now)];
  // The address is part of the name, so the count belongs to the person and holds no address in Redis.
  const tries = (user: User) => `code:${user.accountId}:${hashLinkSecret(user.email)}`;
  const refuse = (reply: FastifyReply, status: number, errorCode: string) =>
    reply.code(status).send({ code: errorCode });

  /** The second code is right: finish the sign in. A new way to get codes is also saved and reported. */
  async function finish(request: FastifyRequest, reply: FastifyReply, user: User, turnOn?: Partial<User>) {
    const time = now();
    await clearTries(redis, tries(user));
    const [business] = await withAccount(pool, user.accountId, async (tx) => {
      if (turnOn) {
        await tx.update(users).set(turnOn).where(eq(users.id, user.id));
        await record(tx, request, user.id, 'staff.second_factor_on');
      }
      await openSession(tx, request, reply, user, { complete: true, now: time });
      return tx.select({ timezone: accounts.timezone }).from(accounts);
    });
    if (turnOn) {
      const words = messages(toLanguage(user.preferredLocale)).email;
      const when = new Intl.DateTimeFormat(user.preferredLocale, {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: business?.timezone ?? 'UTC',
      }).format(time);
      // The sign in is done. A message that fails is in the record, and does not undo it.
      await sendStaffEmail({ pool, send }, user.accountId, 'M46', {
        to: user.email,
        subject: words.changeSubject,
        text: fill(words.secondCodeOn, { time: when }),
      }).catch((error: Error) => request.log.error({ errorName: error.name }, 'email not sent'));
    }
    return reply.send({ next: 'done' });
  }

  /** Makes a new email code and ends the older ones. At most 1 email goes out in 60 seconds (26.3.9). */
  async function sendCode(user: User) {
    const wait = `codemail:${user.accountId}:${hashLinkSecret(user.email)}`;
    if (!(await redis.set(wait, '1', 'EX', 60, 'NX'))) return;
    try {
      const value = String(randomInt(1_000_000)).padStart(6, '0');
      const time = now();
      await withAccount(pool, user.accountId, async (tx) => {
        await tx
          .update(authTokens)
          .set({ consumedAt: time })
          .where(and(...emailCodes(user), isNull(authTokens.consumedAt)));
        await tx.insert(authTokens).values({
          accountId: user.accountId,
          guardScope: 'staff',
          purpose: 'email_2fa',
          target: user.email,
          tokenHash: hashLinkSecret(value),
          expiresAt: new Date(time.getTime() + CODE_LIFE_MS),
        });
      });
      const words = messages(toLanguage(user.preferredLocale)).email;
      await sendStaffEmail({ pool, send }, user.accountId, 'M11', {
        to: user.email,
        subject: words.codeSubject,
        text: fill(words.codeText, { code: value }),
      });
    } catch (error) {
      await redis.del(wait);
      throw error;
    }
  }

  const emailCodes = (user: User) => [
    eq(authTokens.guardScope, 'staff'),
    eq(authTokens.purpose, 'email_2fa'),
    eq(authTokens.target, user.email),
  ];

  /** Uses the email code, or says why it does not work. */
  async function useEmailCode(tx: Transaction, user: User, value: string): Promise<string | null> {
    const [token] = await tx
      .select()
      .from(authTokens)
      .where(and(...emailCodes(user)))
      .orderBy(desc(authTokens.id))
      .limit(1)
      .for('update');
    if (!token || token.consumedAt || token.expiresAt <= now()) return ERROR_CODES.codeExpired;
    const right = matchesLinkSecret(value, token.tokenHash);
    const attempts = token.attempts + (right ? 0 : 1);
    await tx
      .update(authTokens)
      // A right code works 1 time. A code with 5 wrong tries ends (26.3.8).
      .set({ attempts, consumedAt: right || attempts >= WRONG_TRIES ? now() : null })
      .where(eq(authTokens.id, token.id));
    return right ? null : ERROR_CODES.codeWrong;
  }

  server.post('/admin/auth/second-factor', { preHandler: stepOne }, async (request, reply) => {
    const user = request.stepOne as User;
    const { method, code: value } = checkBody.parse(request.body);
    // A person can use a way that is turned on. With none turned on, an email code turns on email codes.
    const allowed = method === 'app' ? user.totpEnabledAt : user.email2faEnabledAt || !hasSecondCode(user);
    if (!allowed) return refuse(reply, 409, ERROR_CODES.stateNotAllowed);

    if (value === undefined) {
      if (method === 'app') return refuse(reply, 400, ERROR_CODES.validationFailed);
      await sendCode(user);
      return reply.send({ next: 'code_sent' });
    }
    if (!(await takeTry(redis, tries(user)))) return refuse(reply, 429, ERROR_CODES.tooManyAttempts);

    if (method === 'email') {
      const problem = await withAccount(pool, user.accountId, (tx) => useEmailCode(tx, user, value));
      if (problem) return refuse(reply, 400, problem);
      const first = user.email2faEnabledAt ? undefined : { email2faEnabledAt: now(), emailVerifiedAt: now() };
      return finish(request, reply, user, first);
    }

    const secret = openValue(keys, user.totpSecretEnc as string, secretPlace(user));
    const counter = matchTotp(secret, value, now(), user.totpLastCounter);
    if (counter === null) return refuse(reply, 400, ERROR_CODES.codeWrong);
    // 2 requests with the same code at the same time: only 1 can move the counter (26.3.4).
    const moved = await withAccount(pool, user.accountId, (tx) =>
      tx
        .update(users)
        .set({ totpLastCounter: counter })
        .where(and(eq(users.id, user.id), or(isNull(users.totpLastCounter), lt(users.totpLastCounter, counter))))
        .returning({ id: users.id }),
    );
    if (moved.length === 0) return refuse(reply, 400, ERROR_CODES.codeWrong);
    return finish(request, reply, user);
  });

  // Set up of the app. Only a person with no second code yet: the password alone must not replace one.
  server.post('/admin/auth/second-factor/setup', { preHandler: stepOne }, async (request, reply) => {
    const user = request.stepOne as User;
    if (hasSecondCode(user)) return refuse(reply, 409, ERROR_CODES.stateNotAllowed);
    const secret = createTotpSecret();
    await withAccount(pool, user.accountId, (tx) =>
      tx
        .update(users)
        .set({ totpSecretEnc: sealValue(keys, secret, secretPlace(user)) })
        .where(eq(users.id, user.id)),
    );
    const label = encodeURIComponent(`Rezervate:${user.email}`);
    return reply.send({ otpauth_url: `otpauth://totp/${label}?secret=${secret}&issuer=Rezervate`, secret });
  });

  server.post('/admin/auth/second-factor/enable', { preHandler: stepOne }, async (request, reply) => {
    const user = request.stepOne as User;
    const { code: value } = enableBody.parse(request.body);
    if (hasSecondCode(user) || !user.totpSecretEnc) return refuse(reply, 409, ERROR_CODES.stateNotAllowed);
    if (!(await takeTry(redis, tries(user)))) return refuse(reply, 429, ERROR_CODES.tooManyAttempts);
    const counter = matchTotp(openValue(keys, user.totpSecretEnc, secretPlace(user)), value, now(), null);
    if (counter === null) return refuse(reply, 400, ERROR_CODES.codeWrong);
    return finish(request, reply, user, { totpEnabledAt: now(), totpLastCounter: counter });
  });
}
