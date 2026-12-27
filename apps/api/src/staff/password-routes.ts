// A new password by link (26.3.10, 26.3.13, 26.3.14): requests B05 and B06. Invited people use B06 also.
import {
  accounts,
  authTokens,
  hashLinkSecret,
  hashPassword,
  isWeakPassword,
  type Pool,
  userSessions,
  users,
  withAccount,
} from '@rezervate/db';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { changeEmail } from './change-email.ts';
import { record } from './finish-sign-in.ts';
import { endLinks, newLink, RESET_LIFE_MS, staffPasswordLink } from './password-links.ts';
import { sendStaffEmail } from './staff-email.ts';
import { emailWait, nameOf, takeEmailTurn, triesOf } from './try-limit.ts';

const requestBody = z.object({ email: z.string().trim().toLowerCase().min(1).max(190) });
// The password rule answers for the length, so the person gets 1 clear message.
const confirmBody = z.object({ token: z.string().min(1).max(100), new_password: z.string().max(1000) });

interface Deps {
  pool: Pool;
  redis: Redis;
  send: SendEmail;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

/**
 * Sends a link to set a new password to the address of an account. `helper` is the name of the IT person
 * who asked for it. False when no email went out: no such account, or one went out less than 60 seconds ago.
 */
export async function sendResetLink(
  { pool, redis, send, web, now }: Omit<Deps, 'hotel'>,
  accountId: number,
  email: string,
  helper?: string,
): Promise<boolean> {
  const time = now();
  const found = await withAccount(pool, accountId, async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(and(eq(users.email, email), eq(users.isActive, true)));
    // A person who did not set the first password yet needs a new invitation from the owner.
    return user?.passwordHash ? user : null;
  });
  if (!found || !(await takeEmailTurn(redis, emailWait('password', accountId, email)))) return false;
  const link = await withAccount(pool, accountId, (tx) =>
    newLink(tx, { accountId, email, expiresAt: new Date(time.getTime() + RESET_LIFE_MS) }, web),
  );
  const words = messages(toLanguage(found.preferredLocale)).email;
  await sendStaffEmail({ pool, send }, accountId, 'M12', {
    to: email,
    subject: words.resetSubject,
    text: helper ? fill(words.helpResetText, { name: helper, link }) : fill(words.resetText, { link }),
  });
  return true;
}

export function passwordRoutes(server: FastifyInstance, { pool, redis, send, web, hotel, now }: Deps) {
  // Emails that go out after the answer. The server waits for them before it stops.
  const pending = new Set<Promise<unknown>>();
  server.addHook('onClose', async () => {
    await Promise.all(pending);
  });

  server.post('/admin/auth/password-reset/request', { preHandler: hotel }, async (request, reply) => {
    const { email } = requestBody.parse(request.body);
    // The work runs after the answer, so a known and an unknown address take the same time (26.3.10).
    const work: Promise<unknown> = sendResetLink({ pool, redis, send, web, now }, request.accountId as number, email)
      .catch((error: Error) => request.log.error({ errorName: error.name }, 'password email not sent'))
      .finally(() => pending.delete(work));
    pending.add(work);
    return reply.send({ sent: true });
  });

  server.post('/admin/auth/password-reset/confirm', { preHandler: hotel }, async (request, reply) => {
    const accountId = request.accountId as number;
    const { token, new_password: password } = confirmBody.parse(request.body);
    const time = now();
    const open = and(
      staffPasswordLink,
      eq(authTokens.tokenHash, hashLinkSecret(token)),
      isNull(authTokens.consumedAt),
      gt(authTokens.expiresAt, time),
    );
    const invalid = () => reply.code(400).send({ code: ERROR_CODES.linkInvalid });

    // A dead link says so first, also for a weak password.
    const [link] = await withAccount(pool, accountId, (tx) => tx.select().from(authTokens).where(open));
    if (!link) return invalid();
    if (isWeakPassword(password)) return reply.code(400).send({ code: ERROR_CODES.passwordWeak });
    // Outside the transaction, because it takes long on purpose.
    const passwordHash = await hashPassword(password);

    const before = await withAccount(pool, accountId, async (tx) => {
      // 2 requests at the same time: only 1 gets the row (26.2.6).
      const [used] = await tx.update(authTokens).set({ consumedAt: time }).where(open).returning();
      if (!used) return null;
      const [user] = await tx
        .select()
        .from(users)
        .where(and(eq(users.email, used.target), eq(users.isActive, true)))
        .for('update');
      if (!user) return null;
      await tx
        .update(users)
        .set({ passwordHash, passwordChangedAt: time, emailVerifiedAt: time, mustChangePassword: false })
        .where(eq(users.id, user.id));
      await tx.delete(userSessions).where(eq(userSessions.userId, user.id));
      await endLinks(tx, used.target, time);
      await record(tx, request, user.id, 'staff.password_set');
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      return { ...user, timeZone: business?.timezone };
    });
    if (!before) return invalid();

    // A person who forgot the password can sign in at once.
    await redis.del(triesOf('signin', accountId, nameOf(before)));
    // The first password of an invited person is not a change.
    if (before.passwordHash)
      await changeEmail({ pool, send }, request, before, 'passwordChanged', time, before.timeZone);
    return reply.send({ done: true });
  });
}
