// The IT person of a business helps a locked out owner. Not yet in the SRS.
// The IT person never sees a password or a link: both go only to the email address of the owner.
import { accounts, type Pool, type Transaction, userSessions, users, withAccount } from '@rezervate/db';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { changeEmail } from './change-email.ts';
import { record } from './finish-sign-in.ts';
import { sendResetLink } from './password-routes.ts';
import { requireStaff, type Staff } from './require-staff.ts';
import { nameOf, triesOf } from './try-limit.ts';
import { NO_SECOND_CODE } from './users-routes.ts';

const userId = z.object({ id: z.coerce.number().int().positive() });

const listAnswer = z.object({
  items: z.array(
    z.object({ id: z.number(), name: z.string(), email: z.string().nullable(), second_factor_on: z.boolean() }),
  ),
});

interface Deps {
  pool: Pool;
  redis: Redis;
  send: SendEmail;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

/** Owners who can sign in. An owner with no first password yet needs an invitation, not this help. */
const activeOwner = and(eq(users.role, 'owner'), eq(users.isActive, true), isNotNull(users.passwordHash));

export function ownerHelpRoutes(server: FastifyInstance, { pool, redis, send, web, hotel, now }: Deps) {
  const support = [hotel, requireStaff(pool, 'helpOwner', now)];

  /** The owner, locked for this change. The owner hears of each step by email, so an owner needs one. */
  async function ownerWithEmail(tx: Transaction, id: number) {
    const [owner] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, id), activeOwner))
      .for('update');
    if (!owner) return ERROR_CODES.notFound;
    return owner.email ? { ...owner, email: owner.email } : ERROR_CODES.stateNotAllowed;
  }

  const refuse = (reply: FastifyReply, code: string) =>
    reply.code(code === ERROR_CODES.notFound ? 404 : 409).send({ code });

  server.get('/admin/owners', { preHandler: support }, async (request) => {
    const owners = await withAccount(pool, request.accountId as number, (tx) =>
      tx.select().from(users).where(activeOwner).orderBy(asc(users.name), asc(users.id)),
    );
    return listAnswer.parse({
      items: owners.map((owner) => ({
        id: owner.id,
        name: owner.name,
        email: owner.email,
        second_factor_on: Boolean(owner.totpEnabledAt || owner.email2faEnabledAt),
      })),
    });
  });

  server.post('/admin/owners/:id/reset-link', { preHandler: support }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const { id } = userId.parse(request.params);
    const owner = await withAccount(pool, accountId, (tx) => ownerWithEmail(tx, id));
    if (typeof owner === 'string') return refuse(reply, owner);
    const sent = await sendResetLink({ pool, redis, send, web, now }, accountId, owner.email, staff.name);
    if (!sent) return reply.code(429).send({ code: ERROR_CODES.emailWait });
    await withAccount(pool, accountId, (tx) => record(tx, request, staff.userId, 'staff.reset_link_sent', id));
    return reply.send({ sent: true });
  });

  server.post('/admin/owners/:id/reset-second-code', { preHandler: support }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const { id } = userId.parse(request.params);
    const time = now();
    const result = await withAccount(pool, accountId, async (tx) => {
      const owner = await ownerWithEmail(tx, id);
      if (typeof owner === 'string') return owner;
      if (!owner.totpEnabledAt && !owner.email2faEnabledAt) return ERROR_CODES.stateNotAllowed;
      await tx.update(users).set(NO_SECOND_CODE).where(eq(users.id, id));
      await tx.delete(userSessions).where(eq(userSessions.userId, id));
      await record(tx, request, staff.userId, 'staff.second_factor_reset', id);
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      return { owner, timeZone: business?.timezone };
    });
    if (typeof result === 'string') return refuse(reply, result);
    await redis.del(triesOf('code', accountId, nameOf(result.owner)));
    const { owner, timeZone } = result;
    await changeEmail({ pool, send }, request, owner, 'secondCodeResetByIt', time, timeZone, staff.name);
    return reply.send({ saved: true });
  });
}
