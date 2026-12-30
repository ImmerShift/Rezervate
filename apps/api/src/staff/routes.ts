// The staff requests of section 26.9. This file holds sign in (B01) and sign out (B03), and adds the others.
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashPassword, type Keys, type Pool, users, verifyPassword, withAccount } from '@rezervate/db';
import { needsSecondCode, normalizePhone, type Role } from '@rezervate/domain';
import {
  createLocalFileStore,
  defaultPaymentGateways,
  type FileStore,
  type PaymentGatewayRegistry,
  pointsTo,
  type SendEmail,
  type SendWhatsApp,
  scanWebsite,
  type VerifyTurnstile,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { billRoutes } from '../hotel/bill-routes.ts';
import { bookingActionsRoutes } from '../hotel/booking-actions-routes.ts';
import { iotRoutes } from '../hotel/iot-routes.ts';
import { issueRoutes } from '../hotel/issue-routes.ts';
import { staffMessageRoutes } from '../hotel/message-routes.ts';
import { paymentSettingsRoutes } from '../hotel/payment-settings-routes.ts';
import { profileRoutes } from '../hotel/profile-routes.ts';
import { scanRoutes } from '../hotel/scan-routes.ts';
import { settingsRoutes } from '../hotel/settings-routes.ts';
import { setupRoutes } from '../hotel/setup-routes.ts';
import { termsRoutes } from '../hotel/terms-routes.ts';
import { textRoutes } from '../hotel/text-routes.ts';
import { requireHotel } from '../hotel-scope.ts';
import { closedDateRoutes } from '../rooms/closed-date-routes.ts';
import { offerRoutes } from '../rooms/offer-routes.ts';
import { unitPhotoRoutes } from '../rooms/photo-routes.ts';
import { planRoutes } from '../rooms/plan-routes.ts';
import { priceRoutes } from '../rooms/price-routes.ts';
import { roomRoutes } from '../rooms/room-routes.ts';
import { emailRoutes } from './email-routes.ts';
import { lockUnchanged, openSession } from './finish-sign-in.ts';
import { meRoutes } from './me-routes.ts';
import { ownerHelpRoutes } from './owner-help-routes.ts';
import { passwordRoutes } from './password-routes.ts';
import { photoRoutes } from './photo-routes.ts';
import { secondCodeRoutes } from './second-code-routes.ts';
import { endSession, readCookie, sessionCookie } from './sessions.ts';
import { clearTries, nameOf, takeTry, triesOf } from './try-limit.ts';
import { usersRoutes } from './users-routes.ts';

export interface StaffOptions {
  pool: Pool;
  redis: Redis;
  baseDomain: string;
  /** For the secret of the code app. */
  keys: Keys;
  /** Optional explicit secret LINK_SIGNING_KEY for booking links (4.1.2). */
  linkSigningKey?: string | undefined;
  send: SendEmail;
  sendWhatsApp?: SendWhatsApp | undefined;
  /** The address of the website. A link in an email takes its "https" and port from here. */
  webUrl: string;
  now?: () => Date;
  /** A test gives its own, so it calls no website. */
  scan?: typeof scanWebsite;
  points?: typeof pointsTo;
  /** Where the photos of hotels are kept. */
  files?: FileStore;
  // shortcut: lets local development skip the second code, remove when OTP UX is finalized in the final phase.
  skipSecondCode?: boolean;
  verifyTurnstile?: VerifyTurnstile;
  turnstileSiteKey?: string | null;
  googleClientId?: string | null;
  /** A test passes a mock gateway registry so no external payment API is called. */
  paymentGateways?: PaymentGatewayRegistry;
  /** A test may override receipt PDF rendering to simulate file service failure (4.4.8, T-98). */
  renderReceiptPdf?: (input: import('@rezervate/domain').ReceiptPdfInput) => Uint8Array;
}

const loginBody = z.object({
  // An email address or a phone number.
  login: z.string().trim().toLowerCase().min(1).max(190),
  password: z.string().min(1).max(200),
});

const loginAnswer = z.object({
  next: z.enum(['second_factor', 'set_up_second_factor', 'done']),
  methods: z.array(z.enum(['app', 'email'])),
  // A person with a phone number only cannot get codes by email.
  has_email: z.boolean(),
});

export const staffRoutes: FastifyPluginAsync<StaffOptions> = async (
  server,
  {
    pool,
    redis,
    baseDomain,
    keys,
    linkSigningKey,
    send,
    sendWhatsApp,
    webUrl,
    now = () => new Date(),
    scan = scanWebsite,
    points = pointsTo,
    // A test that keeps no file needs no folder of its own. The program always gives one.
    files = createLocalFileStore(path.join(tmpdir(), 'rezervate-test-files')),
    skipSecondCode = false,
    paymentGateways = defaultPaymentGateways(),
  },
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
  ownerHelpRoutes(server, { pool, redis, send, web, hotel, now });
  meRoutes(server, { pool, redis, send, hotel, now });
  photoRoutes(server, { pool, hotel, now });
  emailRoutes(server, { pool, redis, send, hotel, now });
  setupRoutes(server, { pool, web, hotel, now });
  profileRoutes(server, { pool, hotel, now });
  settingsRoutes(server, { pool, hotel, now, baseDomain, points });
  paymentSettingsRoutes(server, { pool, redis, keys, send, web, hotel, now, skipSecondCode, paymentGateways });
  scanRoutes(server, { pool, redis, hotel, now, scan });
  textRoutes(server, { pool, hotel, now });
  termsRoutes(server, { pool, hotel, now });
  roomRoutes(server, { pool, hotel, now });
  priceRoutes(server, { pool, hotel, now });
  unitPhotoRoutes(server, { pool, hotel, now, files });
  planRoutes(server, { pool, hotel, now });
  offerRoutes(server, { pool, hotel, now });
  closedDateRoutes(server, { pool, hotel, now });
  issueRoutes(server, { pool, send, hotel, now });
  iotRoutes(server, { pool, keys, webUrl, hotel, now });
  billRoutes(server, { pool, hotel, now });
  bookingActionsRoutes(server, { pool, keys, linkSigningKey, send, sendWhatsApp, webUrl, baseDomain, hotel, now });
  staffMessageRoutes(server, { pool, keys, send, sendWhatsApp, webUrl, hotel, now });

  // shortcut: the limit counts each person, not each sender. 1 sender can try many names, and each try
  // costs the server 64 MB for a moment. Build file 20 adds the limit for each address.
  server.post('/admin/auth/login', { preHandler: hotel }, async (request, reply) => {
    const accountId = request.accountId as number;
    const { login, password } = loginBody.parse(request.body);
    const phone = normalizePhone(login);
    const named = login.includes('@') ? eq(users.email, login) : phone ? eq(users.phone, phone) : null;
    const [user] = named
      ? await withAccount(pool, accountId, (tx) =>
          tx
            .select()
            .from(users)
            .where(and(named, eq(users.isActive, true))),
        )
      : [];
    // The email and the phone of 1 person share 1 count. A name that no person has gets its own count.
    const tries = triesOf('signin', accountId, user ? nameOf(user) : (phone ?? login));
    if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });

    // Outside the transaction, because the check takes long on purpose.
    const right = await verifyPassword(password, user?.passwordHash ?? noUser);
    if (!right || !user?.passwordHash) return reply.code(401).send({ code: ERROR_CODES.loginFailed });
    await clearTries(redis, tries);

    // The ways to get a code that this person turned on.
    const methods = [user.totpEnabledAt && 'app', user.email2faEnabledAt && 'email'].filter(Boolean);
    const next = skipSecondCode
      ? 'done'
      : methods.length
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
    return reply.send(loginAnswer.parse({ next, methods, has_email: Boolean(user.email) }));
  });

  // No sign in is necessary to end a session: the cookie names only itself.
  server.post('/admin/auth/logout', { preHandler: hotel }, async (request, reply) => {
    const cookie = readCookie(request.headers.cookie);
    if (cookie) await withAccount(pool, request.accountId as number, (tx) => endSession(tx, cookie));
    return reply.header('set-cookie', sessionCookie('', 0)).send({ signed_in: false });
  });
};
