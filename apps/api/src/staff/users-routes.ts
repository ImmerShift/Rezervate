// Staff accounts, for the owner (26.2, 26.5): requests B70, B71, B72 and B81.

import {
  accounts,
  hashPassword,
  type Pool,
  properties,
  type Transaction,
  temporaryPassword,
  userSessions,
  users,
  withAccount,
} from '@rezervate/db';
import { canHelp, DEPARTMENTS, helpsStaff, normalizePhone, ROLES, type Role } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { isDuplicate } from '../hotel/shared.ts';
import { changeEmail } from './change-email.ts';
import { record } from './finish-sign-in.ts';
import { endLinks, INVITE_LIFE_MS, newLink } from './password-links.ts';
import { photoVersions } from './photo-routes.ts';
import { requireStaff, type Staff } from './require-staff.ts';
import { sendStaffEmail } from './staff-email.ts';
import { nameOf, triesOf } from './try-limit.ts';

const inviteBody = z.object({
  name: z.string().trim().min(2).max(120),
  // 1 of the 2, or both.
  email: z.string().trim().toLowerCase().max(190).pipe(z.email()).optional(),
  phone: z.string().trim().max(30).optional(),
  role: z.enum(ROLES),
  department: z.enum(DEPARTMENTS).nullable().optional(),
  title: z.string().trim().max(80).optional(),
  hotel_ids: z.array(z.int().positive()).max(500).optional(),
  // Rooms come with build file 4. Until then no room can be named.
  room_ids: z.array(z.never()).optional(),
});
const userId = z.object({ id: z.coerce.number().int().positive() });
const changeBody = z.object({
  name: inviteBody.shape.name.optional(),
  role: inviteBody.shape.role.optional(),
  department: z.enum(DEPARTMENTS).nullable().optional(),
  title: inviteBody.shape.title,
  // An empty text removes the number.
  phone: inviteBody.shape.phone,
  hotel_ids: inviteBody.shape.hotel_ids,
  room_ids: inviteBody.shape.room_ids,
  is_active: z.boolean().optional(),
  reset_second_factor: z.boolean().optional(),
});

const listAnswer = z.object({
  hotels: z.array(z.object({ id: z.number(), name: z.string() })),
  items: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      email: z.string().nullable(),
      phone: z.string().nullable(),
      /** True when the owner or a manager can set a temporary password for this person. */
      can_set_temporary: z.boolean(),
      temporary: z.boolean(),
      title: z.string().nullable(),
      role: z.enum(ROLES),
      department: z.enum(DEPARTMENTS).nullable(),
      hotel_ids: z.array(z.number()).nullable(),
      is_active: z.boolean(),
      invited: z.boolean(),
      second_factor_on: z.boolean(),
      last_login_at: z.date().nullable(),
      photo: z.number().nullable(),
    }),
  ),
});

/** The values of a person with no second code. */
export const NO_SECOND_CODE = {
  totpSecretEnc: null,
  totpEnabledAt: null,
  totpLastCounter: null,
  email2faEnabledAt: null,
};

/** True when each number is a hotel of this business. */
async function allHotels(tx: Transaction, ids: number[]) {
  if (!ids.length) return true;
  const found = await tx.select({ id: properties.id }).from(properties).where(inArray(properties.id, ids));
  return found.length === ids.length;
}

interface Deps {
  pool: Pool;
  redis: Redis;
  send: SendEmail;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

type User = typeof users.$inferSelect;

/**
 * A temporary password is for a person with no own password: not set yet, still the temporary one, or no
 * email to set a new one with. Other people use "I forgot my password".
 */
const mayGetPassword = (user: User) => user.isActive && (!user.passwordHash || !user.email || user.mustChangePassword);

export function usersRoutes(server: FastifyInstance, { pool, redis, send, web, hotel, now }: Deps) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  /** Makes the link of an invitation, and gives the email that carries it. */
  async function invitation(tx: Transaction, request: FastifyRequest, user: User & { email: string }) {
    const time = now();
    await endLinks(tx, user.email, time);
    const expiresAt = new Date(time.getTime() + INVITE_LIFE_MS);
    const link = await newLink(tx, { accountId: user.accountId, email: user.email, expiresAt }, web);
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
    const phone = body.phone ? normalizePhone(body.phone) : null;
    if ((body.phone && !phone) || (!body.email && !phone)) {
      return reply.code(400).send({ code: ERROR_CODES.validationFailed });
    }
    // With no email there is no invitation link, so the person starts with a temporary password.
    const first = body.email ? null : temporaryPassword();
    // Outside the transaction, because it takes long on purpose.
    const passwordHash = first ? await hashPassword(first) : null;
    const result = await withAccount(pool, accountId, async (tx) => {
      // An owner manages the whole account, so an owner has no hotel limit.
      if (body.role === 'owner' && hotels.length) return ERROR_CODES.validationFailed;
      if (!(await allHotels(tx, hotels))) return ERROR_CODES.validationFailed;
      const [user] = await tx
        .insert(users)
        .values({
          accountId,
          name: body.name,
          email: body.email ?? null,
          phone,
          passwordHash,
          mustChangePassword: Boolean(first),
          title: body.title || null,
          role: body.role,
          department: body.department ?? null,
          propertyScope: hotels.length ? hotels : null,
        })
        // The email or the phone number is in use.
        .onConflictDoNothing()
        .returning();
      if (!user) return ERROR_CODES.emailInUse;
      await record(tx, request, request.staff?.userId as number, 'staff.invited', user.id);
      const invite = user.email ? await invitation(tx, request, { ...user, email: user.email }) : null;
      return { id: user.id, invite };
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.emailInUse ? 409 : 400).send({ code: result });
    }
    if (first) return reply.send({ id: result.id, email_sent: false, temporary_password: first });
    const sent = result.invite ? await deliver(request, result.invite) : false;
    return reply.send({ id: result.id, email_sent: sent });
  });

  server.post('/admin/users/:id/invite', { preHandler: owner }, async (request, reply) => {
    const { id } = userId.parse(request.params);
    const result = await withAccount(pool, request.accountId as number, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, id)).for('update');
      if (!user) return ERROR_CODES.notFound;
      // Only a person with no password yet, and not switched off.
      if (user.passwordHash || !user.isActive || !user.email) return ERROR_CODES.stateNotAllowed;
      await record(tx, request, request.staff?.userId as number, 'staff.invited_again', user.id);
      return invitation(tx, request, { ...user, email: user.email });
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.notFound ? 404 : 409).send({ code: result });
    }
    return reply.send({ sent: await deliver(request, result) });
  });

  // The owner sees each person. A manager sees the people that a manager may help.
  const helper = [hotel, requireStaff(pool, 'changeOwnAccount', now)];

  server.get('/admin/users', { preHandler: helper }, async (request, reply) => {
    const staff = request.staff as Staff;
    if (!helpsStaff(staff.role)) return reply.code(403).send({ code: ERROR_CODES.forbidden });
    return withAccount(pool, request.accountId as number, async (tx) => {
      const people = await tx.select().from(users).orderBy(asc(users.name), asc(users.id));
      const photos = await photoVersions(tx);
      return listAnswer.parse({
        hotels: await tx
          .select({ id: properties.id, name: properties.name })
          .from(properties)
          .where(eq(properties.isActive, true))
          .orderBy(asc(properties.id)),
        items: people
          .filter((user) =>
            canHelp(
              { role: staff.role, hotels: staff.propertyScope },
              { role: user.role as Role, hotels: user.propertyScope },
            ),
          )
          .map((user) => ({
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            can_set_temporary: user.id !== staff.userId && mayGetPassword(user),
            temporary: user.mustChangePassword,
            title: user.title,
            role: user.role,
            department: user.department,
            hotel_ids: user.propertyScope,
            is_active: user.isActive,
            invited: !user.passwordHash,
            second_factor_on: Boolean(user.totpEnabledAt || user.email2faEnabledAt),
            last_login_at: user.lastLoginAt,
            photo: photos.get(user.id) ?? null,
          })),
      });
    });
  });

  server.patch('/admin/users/:id', { preHandler: owner }, async (request, reply) => {
    const accountId = request.accountId as number;
    const { id } = userId.parse(request.params);
    const body = changeBody.parse(request.body);
    const actor = request.staff?.userId as number;
    const time = now();

    const result = await withAccount(pool, accountId, async (tx) => {
      // Locked in 1 order, so 2 owners who change each other cannot both pass the check (26.5.4).
      const owners = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.role, 'owner'),
            eq(users.isActive, true),
            isNotNull(users.passwordHash),
            eq(users.mustChangePassword, false),
          ),
        )
        .orderBy(asc(users.id))
        .for('update');
      const [user] = await tx.select().from(users).where(eq(users.id, id)).for('update');
      if (!user) return ERROR_CODES.notFound;

      const role = body.role ?? (user.role as Role);
      const active = body.is_active ?? user.isActive;
      const lastOwner = owners.length === 1 && owners[0]?.id === user.id;
      if (lastOwner && (role !== 'owner' || !active)) return ERROR_CODES.lastOwner;

      const hotels = body.hotel_ids && [...new Set(body.hotel_ids)];
      const phone = body.phone ? normalizePhone(body.phone) : body.phone === '' ? null : undefined;
      // A number that is not a number, or a removal that leaves no way to sign in.
      if (body.phone && !phone) return ERROR_CODES.validationFailed;
      if (phone === null && !user.email) return ERROR_CODES.validationFailed;
      if (phone) {
        const [taken] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.phone, phone), ne(users.id, user.id)));
        if (taken) return ERROR_CODES.emailInUse;
      }
      if (role === 'owner' && hotels?.length) return ERROR_CODES.validationFailed;
      if (hotels && !(await allHotels(tx, hotels))) return ERROR_CODES.validationFailed;
      const scope = role === 'owner' ? null : hotels && (hotels.length ? hotels : null);

      const changes: string[] = [];
      if (role !== user.role) changes.push('staff.role_changed');
      if (active !== user.isActive) changes.push(active ? 'staff.switched_on' : 'staff.switched_off');
      const reset = Boolean(body.reset_second_factor && (user.totpEnabledAt || user.email2faEnabledAt));
      if (reset) changes.push('staff.second_factor_reset');
      const name = body.name !== user.name ? body.name : undefined;
      const newScope = scope !== undefined && String(scope) !== String(user.propertyScope) ? scope : undefined;
      const title = body.title !== undefined && (body.title || null) !== user.title ? body.title || null : undefined;
      const department =
        body.department !== undefined && body.department !== user.department ? body.department : undefined;
      // A change of role, a switch off and a reset end each session of the person at once (26.5.3).
      const endSessions = changes.length > 0;
      const newPhone = phone !== undefined && phone !== user.phone ? phone : undefined;
      if ([name, newScope, title, department, newPhone].some((value) => value !== undefined)) {
        changes.push('staff.changed');
      }
      if (!changes.length) return { user, reset };

      await tx
        .update(users)
        .set({
          name,
          title,
          department,
          phone: newPhone,
          role,
          isActive: active,
          propertyScope: newScope,
          ...(reset ? NO_SECOND_CODE : {}),
        })
        .where(eq(users.id, user.id));
      if (endSessions) await tx.delete(userSessions).where(eq(userSessions.userId, user.id));
      if (!active && user.email) await endLinks(tx, user.email, time);
      for (const change of changes) await record(tx, request, actor, change, user.id);
      return { user, reset };
    }).catch((error: unknown) => {
      if (isDuplicate(error)) return ERROR_CODES.emailInUse;
      throw error;
    });

    if (typeof result === 'string') {
      const conflict = result === ERROR_CODES.lastOwner || result === ERROR_CODES.emailInUse;
      const status = result === ERROR_CODES.notFound ? 404 : conflict ? 409 : 400;
      return reply.code(status).send({ code: result });
    }
    if (result.reset) {
      // The wrong tries of the old code do not count against the new one.
      await redis.del(triesOf('code', accountId, nameOf(result.user)));
      const [business] = await withAccount(pool, accountId, (tx) =>
        tx.select({ timezone: accounts.timezone }).from(accounts),
      );
      await changeEmail({ pool, send }, request, result.user, 'secondCodeReset', time, business?.timezone);
    }
    return reply.send({ saved: true });
  });

  // The owner or a manager gives a person a password. It shows 1 time, and the person then chooses an own one.
  server.post('/admin/users/:id/temporary-password', { preHandler: helper }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const { id } = userId.parse(request.params);
    // Before the slow work below, so other staff cannot make the server busy.
    if (!helpsStaff(staff.role)) return reply.code(403).send({ code: ERROR_CODES.forbidden });
    const password = temporaryPassword();
    // Outside the transaction, because it takes long on purpose.
    const passwordHash = await hashPassword(password);
    const time = now();
    const result = await withAccount(pool, accountId, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, id)).for('update');
      const actor = { role: staff.role, hotels: staff.propertyScope };
      const allowed =
        user && id !== staff.userId && canHelp(actor, { role: user.role as Role, hotels: user.propertyScope });
      if (!user || !allowed) return ERROR_CODES.forbidden;
      if (!mayGetPassword(user)) return ERROR_CODES.stateNotAllowed;
      await tx
        .update(users)
        .set({ passwordHash, passwordChangedAt: time, mustChangePassword: true })
        .where(eq(users.id, id));
      await tx.delete(userSessions).where(eq(userSessions.userId, id));
      if (user.email) await endLinks(tx, user.email, time);
      await record(tx, request, staff.userId, 'staff.temporary_password_set', id);
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      return { user, timeZone: business?.timezone };
    });
    if (typeof result === 'string') {
      return reply.code(result === ERROR_CODES.forbidden ? 403 : 409).send({ code: result });
    }
    await redis.del(triesOf('signin', accountId, nameOf(result.user)));
    await changeEmail({ pool, send }, request, result.user, 'passwordChanged', time, result.timeZone);
    return reply.send({ temporary_password: password });
  });
}
