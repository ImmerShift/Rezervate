// The own account of a staff member (26.5.1, 26.5.2): requests B04 and B73.
import {
  accounts,
  hashPassword,
  isWeakPassword,
  type Pool,
  properties,
  staffAlerts,
  userSessions,
  users,
  verifyPassword,
  withAccount,
} from '@rezervate/db';
import { type Action, can, canSeeHotel, normalizePhone } from '@rezervate/domain';
import type { SendEmail } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { isPaymentTestMode } from '../hotel/payment-settings-routes.ts';
import { isDuplicate } from '../hotel/shared.ts';
import { termsAccepted } from '../hotel/terms-routes.ts';
import { changeEmail } from './change-email.ts';
import { lockUnchanged, record } from './finish-sign-in.ts';
import { endLinks } from './password-links.ts';
import { photoVersions } from './photo-routes.ts';
import { requireStaff, type Staff } from './require-staff.ts';
import { passwordSig, sessionCookie } from './sessions.ts';
import { clearTries, nameOf, takeTry, triesOf } from './try-limit.ts';
import { NO_SECOND_CODE } from './users-routes.ts';

/** The request numbers of section 26.9, with the action that a role needs for each. */
const PERMISSIONS: Record<string, Action> = {
  B03: 'changeOwnAccount',
  B04: 'changeOwnAccount',
  B70: 'manageStaff',
  B71: 'manageStaff',
  B72: 'manageStaff',
  B73: 'changeOwnAccount',
  B81: 'manageStaff',
};

const meAnswer = z.object({
  user: z.object({
    id: z.number(),
    name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    must_change_password: z.boolean(),
    title: z.string().nullable(),
    role: z.string(),
    locale: z.string(),
    second_factor: z.array(z.string()),
    photo: z.number().nullable(),
  }),
  hotels: z.array(z.object({ id: z.number(), name: z.string(), time_zone: z.string() })),
  active_hotel_id: z.number().nullable(),
  permissions: z.array(z.string()),
  open_alerts: z.number(),
  service_notice: z.string(),
  /** True for an owner who did not accept the data terms that apply now (24.1.6). */
  terms_due: z.boolean(),
  /** True while the business payment gateway uses sandbox/test keys (7.4.5). */
  payment_test_mode: z.boolean(),
});

const changeBody = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  locale: z.enum(['en', 'id']).optional(),
  // An empty title removes it.
  title: z.string().trim().max(80).optional(),
  active_hotel_id: z.int().positive().optional(),
  current_password: z.string().max(200).optional(),
  // The password rule answers for the length, so the person gets 1 clear message.
  new_password: z.string().max(1000).optional(),
  // An empty text removes the number. A new number needs the current password.
  phone: z.string().trim().max(30).optional(),
  // Removes the second code, so the next sign in sets it up again.
  reset_second_factor: z.literal(true).optional(),
});

interface Deps {
  pool: Pool;
  redis: Redis;
  send: SendEmail;
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
}

export function meRoutes(server: FastifyInstance, { pool, redis, send, hotel, now }: Deps) {
  // With a temporary password, a person can only read the own account and change the password.
  const signedIn = [hotel, requireStaff(pool, 'changeOwnAccount', now, { temporary: true })];

  server.get('/admin/me', { preHandler: signedIn }, async (request) => {
    const staff = request.staff as Staff;
    const { business, all, photos, termsDue, paymentTestMode, openAlerts } = await withAccount(
      pool,
      request.accountId as number,
      async (tx) => {
        const photos = await photoVersions(tx);
        const termsDue = staff.role === 'owner' && !(await termsAccepted(tx));
        const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
        const all = await tx.select().from(properties).where(eq(properties.isActive, true)).orderBy(asc(properties.id));
        const paymentTestMode = await isPaymentTestMode(tx);
        const [alertRow] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(staffAlerts)
          .where(eq(staffAlerts.status, 'open'));
        return { photos, termsDue, business, all, paymentTestMode, openAlerts: alertRow?.count ?? 0 };
      },
    );
    const hotels = all
      .filter(({ id }) => canSeeHotel(staff.propertyScope, id))
      .map(({ id, name }) => ({ id, name, time_zone: business?.timezone }));
    const active = hotels.find(({ id }) => id === staff.activePropertyId) ?? hotels[0];
    return meAnswer.parse({
      user: {
        id: staff.userId,
        name: staff.name,
        email: staff.email,
        phone: staff.phone,
        must_change_password: staff.mustChangePassword,
        title: staff.title,
        role: staff.role,
        locale: staff.locale,
        second_factor: staff.secondCode,
        photo: photos.get(staff.userId) ?? null,
      },
      hotels,
      active_hotel_id: active?.id ?? null,
      permissions: Object.keys(PERMISSIONS).filter((id) => can(staff.role, PERMISSIONS[id] as Action)),
      open_alerts: openAlerts,
      service_notice: '',
      terms_due: termsDue,
      payment_test_mode: paymentTestMode,
    });
  });

  server.patch('/admin/me', { preHandler: signedIn }, async (request, reply) => {
    const accountId = request.accountId as number;
    const staff = request.staff as Staff;
    const body = changeBody.parse(request.body);
    const newPassword = body.new_password;
    const phone = body.phone ? normalizePhone(body.phone) : body.phone === '' ? null : undefined;
    if (body.phone && !phone) return reply.code(400).send({ code: ERROR_CODES.validationFailed });
    const newPhone = phone !== undefined && phone !== staff.phone;
    if (phone === null && !staff.email) return reply.code(400).send({ code: ERROR_CODES.validationFailed });
    if (staff.mustChangePassword && newPassword === undefined) {
      return reply.code(403).send({ code: ERROR_CODES.passwordChangeRequired });
    }
    if (staff.mustChangePassword && newPassword === body.current_password) {
      return reply.code(400).send({ code: ERROR_CODES.passwordUnchanged });
    }
    const sensitive = newPassword !== undefined || body.reset_second_factor || newPhone;
    const [before] = await withAccount(pool, accountId, (tx) =>
      tx.select().from(users).where(eq(users.id, staff.userId)),
    );
    if (!before?.passwordHash) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });

    // A person at an open computer must not take the account. So these changes need the password.
    if (sensitive) {
      const tries = triesOf('me', accountId, nameOf(staff));
      if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });
      if (!(await verifyPassword(body.current_password ?? '', before.passwordHash))) {
        return reply.code(401).send({ code: ERROR_CODES.loginFailed });
      }
      await clearTries(redis, tries);
    }
    if (newPassword !== undefined && isWeakPassword(newPassword)) {
      return reply.code(400).send({ code: ERROR_CODES.passwordWeak });
    }
    // Outside the transaction, because it takes long on purpose.
    const passwordHash = newPassword === undefined ? undefined : await hashPassword(newPassword);
    const time = now();

    const result = await withAccount(pool, accountId, async (tx) => {
      // A reset of the password, or a change by an owner, that came in the meantime wins.
      const current = await lockUnchanged(tx, before);
      const [session] = await tx
        .select({ id: userSessions.id })
        .from(userSessions)
        .where(eq(userSessions.id, staff.sessionId));
      if (!current || !session) return ERROR_CODES.unauthenticated;
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);
      if (newPhone && phone) {
        const [taken] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.phone, phone), ne(users.id, staff.userId)));
        if (taken) return ERROR_CODES.emailInUse;
      }
      if (newPhone) {
        await tx.update(users).set({ phone }).where(eq(users.id, staff.userId));
        await record(tx, request, staff.userId, 'staff.changed');
      }
      const hotelId = body.active_hotel_id;
      if (hotelId !== undefined) {
        const [found] = await tx
          .select({ id: properties.id })
          .from(properties)
          .where(and(eq(properties.id, hotelId), eq(properties.isActive, true)));
        if (!found || !canSeeHotel(staff.propertyScope, hotelId)) return ERROR_CODES.forbidden;
        await tx.update(userSessions).set({ activePropertyId: hotelId }).where(eq(userSessions.id, staff.sessionId));
      }
      const name = body.name !== before.name ? body.name : undefined;
      const locale = body.locale !== before.preferredLocale ? body.locale : undefined;
      const title = body.title !== undefined && (body.title || null) !== before.title ? body.title || null : undefined;
      if (name !== undefined || locale !== undefined || title !== undefined) {
        await tx.update(users).set({ name, title, preferredLocale: locale }).where(eq(users.id, staff.userId));
        await record(tx, request, staff.userId, 'staff.changed');
      }
      if (passwordHash) {
        await tx
          .update(users)
          .set({ passwordHash, passwordChangedAt: time, mustChangePassword: false })
          .where(eq(users.id, staff.userId));
        // This session stays. Each other session ends (26.5.2).
        await tx
          .delete(userSessions)
          .where(and(eq(userSessions.userId, staff.userId), ne(userSessions.id, staff.sessionId)));
        await tx
          .update(userSessions)
          .set({ passwordSig: passwordSig(passwordHash) })
          .where(eq(userSessions.id, staff.sessionId));
        if (staff.email) await endLinks(tx, staff.email, time);
        await record(tx, request, staff.userId, 'staff.password_changed');
      }
      if (body.reset_second_factor) {
        await tx.update(users).set(NO_SECOND_CODE).where(eq(users.id, staff.userId));
        await tx.delete(userSessions).where(eq(userSessions.userId, staff.userId));
        await record(tx, request, staff.userId, 'staff.second_factor_reset');
      }
      return { timeZone: business?.timezone };
    }).catch((error: unknown) => {
      if (isDuplicate(error)) return ERROR_CODES.emailInUse;
      throw error;
    });
    if (typeof result === 'string') {
      const status = result === ERROR_CODES.forbidden ? 403 : result === ERROR_CODES.emailInUse ? 409 : 401;
      return reply.code(status).send({ code: result });
    }

    const user = { ...before, preferredLocale: body.locale ?? before.preferredLocale };
    if (passwordHash) await changeEmail({ pool, send }, request, user, 'passwordChanged', time, result.timeZone);
    if (body.reset_second_factor) {
      await changeEmail({ pool, send }, request, user, 'secondCodeReset', time, result.timeZone);
      reply.header('set-cookie', sessionCookie('', 0));
    }
    return reply.send({ saved: true });
  });
}
