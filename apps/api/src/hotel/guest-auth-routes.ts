// Optional guest account sign-in (A12, A13, A15, A16) and shared cross-site / rate-limit guards (4.1.6, 4.4.5, 4.7, 4.11.3, 4.11.6).
import { randomInt } from 'node:crypto';
import {
  authTokens,
  createBookingLinkToken,
  createLinkSecret,
  deriveLinkSigningKey,
  findAccountByHost,
  guestSessions,
  guests,
  guestUsers,
  hashLinkSecret,
  type Keys,
  matchesLinkSecret,
  type Pool,
  properties,
  reservationItems,
  reservations,
  type Transaction,
  withAccount,
} from '@rezervate/db';
import type { SendEmail, VerifyTurnstile } from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { sendStaffEmail } from '../staff/staff-email.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

export const GUEST_COOKIE = 'rzv_guest';
const CODE_LIFE_MS = 10 * 60 * 1000;
const GUEST_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_MAX_WRONG = 5;
const CODE_WAIT_MS = 60 * 1000;
// Each new code gives 5 new tries, so 1 address gets 5 codes in 1 hour at most.
const CODES_PER_HOUR = 5;
const IP_CODE_SEND_LIMIT = 5;
const IP_CODE_VERIFY_LIMIT = 10;
const PER_PAGE = 25;

const ipAddress = z.union([z.ipv4(), z.ipv6()]).nullable().catch(null);
const emailSchema = z.string().trim().toLowerCase().email().max(190);
const codeRequestBody = z.object({
  email: emailSchema,
  turnstile_token: z.string().default(''),
});
const verifyCodeBody = z.object({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/),
});
const bookingsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

/** 4.11.6 (T-103): Refuses mutating public requests sent from a different website. */
export function isCrossSiteMutation(request: FastifyRequest): boolean {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return false;
  const secFetchSite = request.headers['sec-fetch-site'];
  if (typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') return true;
  const origin = request.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    try {
      if (new URL(origin).hostname.toLowerCase() !== request.hostname.toLowerCase()) return true;
    } catch {
      return true;
    }
  }
  return false;
}

export function setPrivateGuestHeaders(reply: FastifyReply) {
  return reply
    .header('cache-control', 'no-store')
    .header('x-robots-tag', 'noindex, nofollow')
    .header('referrer-policy', 'no-referrer');
}

export function readGuestCookie(header: string | undefined): string | undefined {
  const pair = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${GUEST_COOKIE}=`));
  return pair?.slice(GUEST_COOKIE.length + 1) || undefined;
}

function guestCookieHeader(value: string, maxAgeSeconds: number, secure: boolean): string {
  const secureFlag = secure ? '; Secure' : '';
  return `${GUEST_COOKIE}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly${secureFlag}; SameSite=Lax`;
}

/** Resolves an active guest session inside a tenant transaction, pruning expired rows. */
export async function readGuestSessionInTx(tx: Transaction, cookieHeader: string | undefined, now: Date) {
  const raw = readGuestCookie(cookieHeader);
  if (!raw) return null;
  const idHash = hashLinkSecret(raw);
  const [found] = await tx
    .select({ session: guestSessions, user: guestUsers })
    .from(guestSessions)
    .innerJoin(
      guestUsers,
      and(eq(guestUsers.accountId, guestSessions.accountId), eq(guestUsers.id, guestSessions.guestUserId)),
    )
    .where(eq(guestSessions.id, idHash))
    .limit(1);
  if (!found) return null;
  if (found.session.expiresAt <= now) {
    await tx.delete(guestSessions).where(eq(guestSessions.id, idHash));
    return null;
  }
  return found;
}

export async function takeRateLimitSlot(
  redis: Redis,
  key: string,
  limit: number,
  windowSeconds = 60,
): Promise<boolean> {
  const replies = await redis.multi().incr(key).expire(key, windowSeconds, 'NX').exec();
  const [error, count] = replies?.[0] ?? [new Error('No answer from Redis')];
  if (error) throw error;
  return (count as number) <= limit;
}

interface GuestAuthDeps {
  pool: Pool;
  redis: Redis;
  keys: Keys;
  linkSigningKey?: string | undefined;
  send: SendEmail;
  baseDomain: string;
  webUrl: string;
  now: () => Date;
  verifyTurnstile: VerifyTurnstile;
}

export function guestAuthRoutes(
  server: FastifyInstance,
  { pool, redis, keys, linkSigningKey, send, baseDomain, webUrl, now, verifyTurnstile }: GuestAuthDeps,
) {
  const useSecureCookie = webUrl.startsWith('https://');

  // A12: POST /public/auth/code (4.7.5, 4.11.3, 4.11.6).
  server.post('/public/auth/code', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (isCrossSiteMutation(request)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

    const clientIp = ipAddress.parse(request.ip);
    const allowed = await takeRateLimitSlot(redis, `rl:a12:${clientIp ?? 'unknown'}`, IP_CODE_SEND_LIMIT, 60);
    if (!allowed) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });

    const parsed = codeRequestBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    if (!(await verifyTurnstile(parsed.data.turnstile_token, clientIp))) {
      return reply.code(400).send({ code: ERROR_CODES.botCheckFailed });
    }

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const time = now();
    const issued = await withAccount(pool, accountId, async (tx) => {
      // 1 request at a time for each address, so 2 presses cannot both pass the limit.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${accountId}, hashtext(${parsed.data.email}))`);
      // 4.7.3: the limit is for the email address, from any network address.
      const recent = await tx
        .select({ at: authTokens.createdAt })
        .from(authTokens)
        .where(
          and(
            eq(authTokens.guardScope, 'guest'),
            eq(authTokens.purpose, 'email_verify'),
            eq(authTokens.target, parsed.data.email),
            gt(authTokens.createdAt, new Date(time.getTime() - 60 * 60 * 1000)),
          ),
        )
        .orderBy(desc(authTokens.createdAt));
      const last = recent[0]?.at;
      if (recent.length >= CODES_PER_HOUR || (last && time.getTime() - last.getTime() < CODE_WAIT_MS)) return false;
      await tx
        .update(authTokens)
        .set({ consumedAt: time })
        .where(
          and(
            eq(authTokens.guardScope, 'guest'),
            eq(authTokens.purpose, 'email_verify'),
            eq(authTokens.target, parsed.data.email),
            isNull(authTokens.consumedAt),
          ),
        );
      await tx.insert(authTokens).values({
        accountId,
        guardScope: 'guest',
        purpose: 'email_verify',
        target: parsed.data.email,
        tokenHash: hashLinkSecret(code),
        expiresAt: new Date(time.getTime() + CODE_LIFE_MS),
        createdAt: time,
      });
      return true;
    });
    if (!issued) return reply.code(429).send({ code: ERROR_CODES.codeWait });

    await sendStaffEmail({ pool, send }, accountId, 'M10', {
      to: parsed.data.email,
      subject: 'Your sign in code',
      text: `Your 6-digit sign in code is ${code}. It works for 10 minutes.`,
    }).catch((err: Error) => request.log.error({ errorName: err.name }, 'M10 guest code email failed'));

    return reply.code(200).send({ sent: true });
  });

  // A13: POST /public/auth/verify (4.7.2, 4.11.3, 4.11.6, T-89).
  server.post('/public/auth/verify', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (isCrossSiteMutation(request)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

    const clientIp = ipAddress.parse(request.ip);
    const allowed = await takeRateLimitSlot(redis, `rl:a13:${clientIp ?? 'unknown'}`, IP_CODE_VERIFY_LIMIT, 60);
    if (!allowed) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });

    const parsed = verifyCodeBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(404).send({ code: ERROR_CODES.notFound });

    const time = now();
    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [tokenRow] = await tx
        .select()
        .from(authTokens)
        .where(
          and(
            eq(authTokens.guardScope, 'guest'),
            eq(authTokens.purpose, 'email_verify'),
            eq(authTokens.target, parsed.data.email),
          ),
        )
        .orderBy(desc(authTokens.id))
        .limit(1)
        .for('update');

      if (!tokenRow) return { status: 400 as const, code: ERROR_CODES.codeExpired };
      if (tokenRow.consumedAt) {
        return tokenRow.attempts >= CODE_MAX_WRONG
          ? { status: 429 as const, code: ERROR_CODES.tooManyAttempts }
          : { status: 400 as const, code: ERROR_CODES.codeExpired };
      }
      if (tokenRow.expiresAt <= time) return { status: 400 as const, code: ERROR_CODES.codeExpired };

      const ok = matchesLinkSecret(parsed.data.code, tokenRow.tokenHash);
      if (!ok) {
        const nextAttempts = tokenRow.attempts + 1;
        await tx
          .update(authTokens)
          .set({
            attempts: nextAttempts,
            consumedAt: nextAttempts >= CODE_MAX_WRONG ? time : null,
          })
          .where(eq(authTokens.id, tokenRow.id));
        return nextAttempts >= CODE_MAX_WRONG
          ? { status: 429 as const, code: ERROR_CODES.tooManyAttempts }
          : { status: 400 as const, code: ERROR_CODES.codeWrong };
      }

      await tx.update(authTokens).set({ consumedAt: time }).where(eq(authTokens.id, tokenRow.id));

      // Upsert guest_users: name from existing guest record or email prefix (A13).
      let [user] = await tx
        .select()
        .from(guestUsers)
        .where(sql`lower(${guestUsers.email}) = ${parsed.data.email}`)
        .limit(1);
      if (!user) {
        const [matchingGuest] = await tx
          .select({ fullName: guests.fullName })
          .from(guests)
          .where(sql`lower(${guests.email}) = ${parsed.data.email}`)
          .orderBy(asc(guests.id))
          .limit(1);
        const fallbackName = parsed.data.email.split('@')[0] || 'Guest';
        const [created] = await tx
          .insert(guestUsers)
          .values({
            accountId,
            email: parsed.data.email,
            fullName: matchingGuest?.fullName ?? fallbackName,
            emailVerifiedAt: time,
            passwordChangedAt: time,
            createdAt: time,
            updatedAt: time,
          })
          .returning();
        user = created as typeof guestUsers.$inferSelect;
      } else if (!user.emailVerifiedAt) {
        await tx.update(guestUsers).set({ emailVerifiedAt: time, updatedAt: time }).where(eq(guestUsers.id, user.id));
      }

      const secret = createLinkSecret();
      const userAgent = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : null;
      await tx.insert(guestSessions).values({
        id: secret.hash,
        accountId,
        guestUserId: user.id,
        passwordSig: hashLinkSecret(user.passwordHash ?? user.email),
        ipAddress: clientIp,
        userAgent: userAgent?.slice(0, 500) ?? null,
        expiresAt: new Date(time.getTime() + GUEST_SESSION_MS),
        lastActiveAt: time,
      });

      return { status: 200 as const, cookieSecret: secret.secret };
    });

    if ('code' in outcome) return reply.code(outcome.status).send({ code: outcome.code });
    return reply
      .code(200)
      .header('set-cookie', guestCookieHeader(outcome.cookieSecret, GUEST_SESSION_MS / 1000, useSecureCookie))
      .send({ signed_in: true });
  });

  // A15: POST /public/auth/logout (4.7.7).
  server.post('/public/auth/logout', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    if (isCrossSiteMutation(request)) return reply.code(403).send({ code: ERROR_CODES.forbidden });

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });

    const raw = readGuestCookie(request.headers.cookie);
    if (!raw) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });

    const ended = await withAccount(pool, accountId, async (tx) => {
      const deleted = await tx
        .delete(guestSessions)
        .where(eq(guestSessions.id, hashLinkSecret(raw)))
        .returning({ id: guestSessions.id });
      return deleted.length > 0;
    });
    if (!ended) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });

    return reply
      .code(200)
      .header('set-cookie', guestCookieHeader('', 0, useSecureCookie))
      .send({ signed_in: false });
  });

  // A16: GET /public/me/bookings (4.7.8): lists bookings of the verified email with re-calculated HMAC booking tokens.
  server.get('/public/me/bookings', async (request, reply) => {
    setPrivateGuestHeaders(reply);
    const parsed = bookingsQuery.safeParse(request.query);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const accountId = await findAccountByHost(pool, request.hostname, baseDomain);
    if (accountId === null) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });

    const time = now();
    const result = await withAccount(pool, accountId, async (tx) => {
      const active = await readGuestSessionInTx(tx, request.headers.cookie, time);
      if (!active) return null;

      const emailLower = active.user.email.trim().toLowerCase();
      const rows = await tx
        .select({
          id: reservations.id,
          reference: reservations.reference,
          status: reservations.status,
          totalIdr: reservations.totalIdr,
          linkVersion: reservations.linkVersion,
          hotelName: properties.name,
        })
        .from(reservations)
        .innerJoin(guests, eq(guests.id, reservations.guestId))
        .innerJoin(properties, eq(properties.id, reservations.propertyId))
        .where(sql`lower(${guests.email}) = ${emailLower}`)
        .orderBy(desc(reservations.id));

      const total = rows.length;
      const start = (parsed.data.page - 1) * PER_PAGE;
      const pageRows = rows.slice(start, start + PER_PAGE);
      const signingKey = deriveLinkSigningKey(keys, linkSigningKey);

      const items = [];
      for (const row of pageRows) {
        const stayItems = await tx
          .select({ checkIn: reservationItems.checkIn, checkOut: reservationItems.checkOut })
          .from(reservationItems)
          .where(eq(reservationItems.reservationId, row.id))
          .orderBy(asc(reservationItems.id));
        const { token } = createBookingLinkToken(signingKey, accountId, row.reference, row.linkVersion);
        items.push({
          reference: row.reference,
          hotel: row.hotelName,
          check_in: stayItems[0]?.checkIn ?? null,
          check_out: stayItems[stayItems.length - 1]?.checkOut ?? null,
          status: row.status,
          total_idr: row.totalIdr,
          booking_token: token,
        });
      }

      return {
        email: active.user.email,
        full_name: active.user.fullName,
        items,
        page: parsed.data.page,
        per_page: PER_PAGE,
        total,
      };
    });

    if (!result) return reply.code(401).send({ code: ERROR_CODES.unauthenticated });
    return reply.code(200).send(result);
  });
}
