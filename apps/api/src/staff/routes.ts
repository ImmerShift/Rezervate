// The staff requests of section 26.9. This file holds sign in (B01) and sign out (B03), and adds the others.
import { randomBytes } from 'node:crypto';
import { hashLinkSecret, hashPassword, type Keys, type Pool, users, verifyPassword, withAccount } from '@rezervate/db';
import { needsSecondCode, type Role } from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { requireHotel } from '../hotel-scope.ts';
import { lockUnchanged, openSession } from './finish-sign-in.ts';
import { meRoutes } from './me-routes.ts';
import { passwordRoutes } from './password-routes.ts';
import { photoRoutes } from './photo-routes.ts';
import { secondCodeRoutes } from './second-code-routes.ts';
import { endSession, readCookie, sessionCookie } from './sessions.ts';
import { clearTries, takeTry } from './try-limit.ts';
import { usersRoutes } from './users-routes.ts';

export interface StaffOptions {
  pool: Pool;
  redis: Redis;
  baseDomain: string;
  /** For the secret of the code app. */
  keys: Keys;
  send: SendEmail;
  /** The address of the website. A link in an email takes its "https" and port from here. */
  webUrl: string;
  now?: () => Date;
}

const loginBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(190)),
  password: z.string().min(1).max(200),
});

const loginAnswer = z.object({
  next: z.enum(['second_factor', 'set_up_second_factor', 'done']),
  methods: z.array(z.enum(['app', 'email'])),
});

export const staffRoutes: FastifyPluginAsync<StaffOptions> = async (
  server,
  { pool, redis, baseDomain, keys, send, webUrl, now = () => new Date() },
) => {
  // A wrong email checks this value, so it takes the same time as a wrong password (26.3.2).
  const noUser = await hashPassword(randomBytes(32).toString('base64'));
  const hotel = requireHotel(pool, baseDomain);

  server.addHook('onRequest', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    // A page of a different web address must not send a change in the name of a person.
    const origin = request.headers.origin;
    if (request.method !== 'GET' && origin && URL.parse(origin)?.hostname !== request.hostname) {
      return reply.code(403).send({ code: ERROR_CODES.forbidden });
    }
  });

  const web = { url: webUrl, baseDomain };
  secondCodeRoutes(server, { pool, redis, keys, send, hotel, now });
  passwordRoutes(server, { pool, redis, send, web, hotel, now });
  usersRoutes(server, { pool, redis, send, web, hotel, now });
  meRoutes(server, { pool, redis, send, hotel, now });
  photoRoutes(server, { pool, hotel, now });

  // shortcut: the limit counts each email, not each sender. 1 sender can try many emails, and each try
  // costs the server 64 MB for a moment. Build file 20 adds the limit for each address.
  server.post('/admin/auth/login', { preHandler: hotel }, async (request, reply) => {
    const accountId = request.accountId as number;
    const { email, password } = loginBody.parse(request.body);
    const tries = `signin:${accountId}:${hashLinkSecret(email)}`;
    if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });

    const [user] = await withAccount(pool, accountId, (tx) =>
      tx
        .select()
        .from(users)
        .where(and(eq(users.email, email), eq(users.isActive, true))),
    );
    // Outside the transaction, because the check takes long on purpose.
    const right = await verifyPassword(password, user?.passwordHash ?? noUser);
    if (!right || !user?.passwordHash) return reply.code(401).send({ code: ERROR_CODES.loginFailed });
    await clearTries(redis, tries);

    // The ways to get a code that this person turned on.
    const methods = [user.totpEnabledAt && 'app', user.email2faEnabledAt && 'email'].filter(Boolean);
    const next = methods.length
      ? 'second_factor'
      : needsSecondCode(user.role as Role)
        ? 'set_up_second_factor'
        : 'done';
    const opened = await withAccount(pool, accountId, async (tx) => {
      if (!(await lockUnchanged(tx, user))) return false;
      await openSession(tx, request, reply, user, { complete: next === 'done', now: now() });
      return true;
    });
    if (!opened) return reply.code(401).send({ code: ERROR_CODES.loginFailed });
    return reply.send(loginAnswer.parse({ next, methods }));
  });

  // No sign in is necessary to end a session: the cookie names only itself.
  server.post('/admin/auth/logout', { preHandler: hotel }, async (request, reply) => {
    const cookie = readCookie(request.headers.cookie);
    if (cookie) await withAccount(pool, request.accountId as number, (tx) => endSession(tx, cookie));
    return reply.header('set-cookie', sessionCookie('', 0)).send({ signed_in: false });
  });
};
