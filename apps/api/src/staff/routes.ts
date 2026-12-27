// B01, B03 and B04 of section 26.9. The staff screens call them.
import { randomBytes } from 'node:crypto';
import {
  accounts,
  hashLinkSecret,
  hashPassword,
  type Keys,
  type Pool,
  properties,
  users,
  verifyPassword,
  withAccount,
} from '@rezervate/db';
import { type Action, can, canSeeHotel, needsSecondCode, type Role } from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { requireHotel } from '../hotel-scope.ts';
import { openSession } from './finish-sign-in.ts';
import { passwordRoutes } from './password-routes.ts';
import { requireStaff } from './require-staff.ts';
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

/** The request numbers of section 26.9, with the action that a role needs for each. */
const PERMISSIONS: Record<string, Action> = { B03: 'changeOwnAccount', B04: 'changeOwnAccount' };

const loginBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(190)),
  password: z.string().min(1).max(200),
});

const loginAnswer = z.object({
  next: z.enum(['second_factor', 'set_up_second_factor', 'done']),
  methods: z.array(z.enum(['app', 'email'])),
});

const meAnswer = z.object({
  user: z.object({ id: z.number(), name: z.string(), email: z.string(), role: z.string(), locale: z.string() }),
  hotels: z.array(z.object({ id: z.number(), name: z.string(), time_zone: z.string() })),
  active_hotel_id: z.number().nullable(),
  permissions: z.array(z.string()),
  open_alerts: z.number(),
  service_notice: z.string(),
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
  usersRoutes(server, { pool, send, web, hotel, now });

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
    await withAccount(pool, accountId, (tx) =>
      openSession(tx, request, reply, user, { complete: next === 'done', now: now() }),
    );
    return reply.send(loginAnswer.parse({ next, methods }));
  });

  // No sign in is necessary to end a session: the cookie names only itself.
  server.post('/admin/auth/logout', { preHandler: hotel }, async (request, reply) => {
    const cookie = readCookie(request.headers.cookie);
    if (cookie) await withAccount(pool, request.accountId as number, (tx) => endSession(tx, cookie));
    return reply.header('set-cookie', sessionCookie('', 0)).send({ signed_in: false });
  });

  server.get('/admin/me', { preHandler: [hotel, requireStaff(pool, 'changeOwnAccount', now)] }, async (request) => {
    const accountId = request.accountId as number;
    const staff = request.staff as NonNullable<typeof request.staff>;
    const { business, all } = await withAccount(pool, accountId, async (tx) => ({
      business: (await tx.select({ timezone: accounts.timezone }).from(accounts))[0],
      all: await tx.select().from(properties).where(eq(properties.isActive, true)).orderBy(asc(properties.id)),
    }));
    const hotels = all
      .filter(({ id }) => canSeeHotel(staff.propertyScope, id))
      .map(({ id, name }) => ({ id, name, time_zone: business?.timezone }));
    const active = hotels.find(({ id }) => id === staff.activePropertyId) ?? hotels[0];
    return meAnswer.parse({
      user: { id: staff.userId, name: staff.name, email: staff.email, role: staff.role, locale: staff.locale },
      hotels,
      active_hotel_id: active?.id ?? null,
      permissions: Object.keys(PERMISSIONS).filter((id) => can(staff.role, PERMISSIONS[id] as Action)),
      // The alert list comes with build file 12, the failure notice with section 25.
      open_alerts: 0,
      service_notice: '',
    });
  });
};
