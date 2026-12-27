// Staff accounts, for the owner (26.2): requests B71 and B81.
import { accounts, type Pool, properties, type Transaction, users, withAccount } from '@rezervate/db';
import { ROLES, type Role } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { eq, inArray } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import * as z from 'zod';
import { record } from './finish-sign-in.ts';
import { INVITE_LIFE_MS, newLink } from './password-links.ts';
import { requireStaff } from './require-staff.ts';
import { sendStaffEmail } from './staff-email.ts';

const inviteBody = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().max(190).pipe(z.email()),
  role: z.enum(ROLES),
  hotel_ids: z.array(z.int().positive()).max(500).optional(),
  // Rooms come with build file 4. Until then no room can be named.
  room_ids: z.array(z.never()).optional(),
});
const userId = z.object({ id: z.coerce.number().int().positive() });

interface Deps {
  pool: Pool;
  send: SendEmail;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

type User = typeof users.$inferSelect;

export function usersRoutes(server: FastifyInstance, { pool, send, web, hotel, now }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  /** Makes the link of an invitation, and gives the email that carries it. */
  async function invitation(tx: Transaction, request: FastifyRequest, user: User) {
    const time = now();
    const link = await newLink(
      tx,
      { accountId: user.accountId, email: user.email, now: time, expiresAt: new Date(time.getTime() + INVITE_LIFE_MS) },
      web,
    );
    const [business] = await tx.select({ name: accounts.name }).from(accounts);
    const words = messages(toLanguage(user.preferredLocale));
    return {
      to: user.email,
      subject: words.email.inviteSubject,
      text: fill(words.email.inviteText, {
        inviter: request.staff?.name ?? '',
        business: business?.name ?? '',
        role: words.roles[user.role as Role],
        link,
      }),
    };
  }

  /** False when the email did not go out. The account stays, and the owner can send again. */
  const deliver = (request: FastifyRequest, email: Awaited<ReturnType<typeof invitation>>) =>
    sendStaffEmail({ pool, send }, request.accountId as number, 'M14', email).then(
      () => true,
      (error: Error) => {
        request.log.error({ errorName: error.name }, 'invitation email not sent');
        return false;
      },
    );

  server.post('/admin/users', { preHandler: owner }, async (request, reply) => {
    const accountId = request.accountId as number;
    const body = inviteBody.parse(request.body);
    const hotels = [...new Set(body.hotel_ids)];
    const result = await withAccount(pool, accountId, async (tx) => {
      if (hotels.length) {
        const found = await tx.select({ id: properties.id }).from(properties).where(inArray(properties.id, hotels));
        if (found.length !== hotels.length) return ERROR_CODES.validationFailed;
      }
      const [user] = await tx
        .insert(users)
        .values({
          accountId,
          name: body.name,
          email: body.email,
          role: body.role,
          propertyScope: hotels.length ? hotels : null,
        })
        .onConflictDoNothing({ target: [users.accountId, users.email] })
        .returning();
      if (!user) return ERROR_CODES.emailInUse;
      await record(tx, request, request.staff?.userId as number, 'staff.invited', user.id);
      return { id: user.id, email: await invitation(tx, request, user) };
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.emailInUse ? 409 : 400).send({ code: result });
    }
    return reply.send({ id: result.id, email_sent: await deliver(request, result.email) });
  });

  server.post('/admin/users/:id/invite', { preHandler: owner }, async (request, reply) => {
    const { id } = userId.parse(request.params);
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, id)).for('update');
      if (!user) return ERROR_CODES.notFound;
      // Only a person with no password yet, and not switched off.
      if (user.passwordHash || !user.isActive) return ERROR_CODES.stateNotAllowed;
      await record(tx, request, request.staff?.userId as number, 'staff.invited_again', user.id);
      return invitation(tx, request, user);
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.notFound ? 404 : 409).send({ code: result });
    }
    return reply.send({ sent: await deliver(request, result) });
  });
}
