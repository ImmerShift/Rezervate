// The server examines the sign in and the role of each staff request (26.1.3).
import { type Pool, type users, withAccount } from '@rezervate/db';
import { type Action, can, type Role } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import type { preHandlerAsyncHookHandler } from 'fastify';
import { readCookie, readSession, sessionCookie } from './sessions.ts';

export interface Staff {
  userId: number;
  /** The stored value of this session, not the cookie. */
  sessionId: string;
  /** The ways to get a second code that are on. */
  secondCode: string[];
  name: string;
  email: string | null;
  phone: string | null;
  /** True while the password is a temporary one. */
  mustChangePassword: boolean;
  title: string | null;
  role: Role;
  locale: string;
  propertyScope: number[] | null;
  activePropertyId: number | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireStaff. */
    staff?: Staff;
    /** Set by requireStepOne. */
    stepOne?: typeof users.$inferSelect;
  }
}

/**
 * For the second step of sign in only: the password was right and the second code is missing.
 * A person who is fully signed in cannot use these requests.
 */
export function requireStepOne(pool: Pool, now: () => Date): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    const cookie = readCookie(request.headers.cookie);
    const found = cookie
      ? await withAccount(pool, request.accountId as number, (tx) => readSession(tx, cookie, now()))
      : null;
    if (!found || found.session.twoFactorVerifiedAt) {
      return reply.code(401).send({ code: ERROR_CODES.unauthenticated });
    }
    request.stepOne = found.user;
  };
}

/**
 * Use after requireHotel. A session of a different business is not found, because of the row rules.
 * With a temporary password, only the requests that allow it work.
 */
export function requireStaff(
  pool: Pool,
  action: Action,
  now: () => Date,
  { temporary = false } = {},
): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    const cookie = readCookie(request.headers.cookie);
    const found = cookie
      ? await withAccount(pool, request.accountId as number, (tx) => readSession(tx, cookie, now()))
      : null;
    // A session without the second code is not a sign in.
    if (!found?.session.twoFactorVerifiedAt) {
      if (cookie && !found) reply.header('set-cookie', sessionCookie('', 0));
      return reply.code(401).send({ code: ERROR_CODES.unauthenticated });
    }
    const { user, session } = found;
    const role = user.role as Role;
    if (!can(role, action)) return reply.code(403).send({ code: ERROR_CODES.forbidden });
    if (user.mustChangePassword && !temporary) {
      return reply.code(403).send({ code: ERROR_CODES.passwordChangeRequired });
    }
    request.staff = {
      userId: user.id,
      sessionId: session.id,
      secondCode: [user.totpEnabledAt && 'app', user.email2faEnabledAt && 'email'].filter(Boolean) as string[],
      name: user.name,
      email: user.email,
      phone: user.phone,
      mustChangePassword: user.mustChangePassword,
      title: user.title,
      role,
      locale: user.preferredLocale,
      propertyScope: user.propertyScope,
      activePropertyId: session.activePropertyId,
    };
  };
}
