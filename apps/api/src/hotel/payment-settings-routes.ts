// Staff payment gateway settings (7.4.1 to 7.4.12): requests B135, B36 and B37.
import { randomInt } from 'node:crypto';
import {
  accounts,
  activityLogs,
  authTokens,
  createLinkSecret,
  hashLinkSecret,
  type Keys,
  matchesLinkSecret,
  matchTotp,
  openValue,
  type Pool,
  paymentGatewayKeys,
  paymentGateways,
  sealValue,
  type Transaction,
  users,
  withAccount,
} from '@rezervate/db';
import { maskSecretHint } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import {
  defaultPaymentGateways,
  type PaymentEnvironment,
  type PaymentGatewayRegistry,
  type SendEmail,
} from '@rezervate/integrations';
import { ERROR_CODES } from '@rezervate/shared';
import { and, asc, desc, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import type { FastifyInstance, preHandlerAsyncHookHandler } from 'fastify';
import type { Redis } from 'ioredis';
import * as z from 'zod';
import { requireStaff, type Staff } from '../staff/require-staff.ts';
import { sendStaffEmail } from '../staff/staff-email.ts';
import { clearTries, emailWait, nameOf, takeEmailTurn, takeTry, triesOf } from '../staff/try-limit.ts';
import { fieldsOf, sendInvalid } from './shared.ts';

const CODE_LIFE_MS = 10 * 60 * 1000;
const WRONG_TRIES = 5;

const saveBody = z.object({
  environment: z.enum(['sandbox', 'production']),
  gateway: z.string().trim().min(1).max(24),
  keys: z.record(z.string().min(1).max(40), z.string().trim().min(5).max(200)),
  code: z.string().regex(/^\d{6}$/),
});

const keysPlace = (accountId: number, rowId: number) => ({
  table: 'payment_gateway_keys',
  column: 'keys_enc',
  accountId,
  rowId,
});

const webhookPlace = (accountId: number, rowId: number) => ({
  table: 'payment_gateway_keys',
  column: 'webhook_secret_enc',
  accountId,
  rowId,
});

const totpPlace = (accountId: number, userId: number) => ({
  table: 'users',
  column: 'totp_secret_enc',
  accountId,
  rowId: userId,
});

/** True when the active gateway of this business uses sandbox/test keys (7.4.5, T-160). */
export async function isPaymentTestMode(tx: Transaction): Promise<boolean> {
  const [business] = await tx.select({ provider: accounts.paymentProvider }).from(accounts);
  if (!business?.provider) return false;
  const [row] = await tx
    .select({ environment: paymentGatewayKeys.environment })
    .from(paymentGatewayKeys)
    .where(eq(paymentGatewayKeys.gatewayCode, business.provider))
    .limit(1);
  return row?.environment === 'sandbox';
}

/** Builds the business-specific webhook URL shown in settings and sent to gateways (7.4.7). */
export function webhookUrlFor(webUrl: string, gatewayCode: string, businessToken: string): string {
  const base = webUrl.replace(/\/$/, '');
  return `${base}/api/webhooks/payments/${encodeURIComponent(gatewayCode)}/${encodeURIComponent(businessToken)}`;
}

/** Opens the encrypted key map of a payment_gateway_keys row. */
export function openGatewayKeys(
  encKeys: Keys,
  row: { id: number; accountId: number; keysEnc: string },
): Record<string, string> {
  const raw = openValue(encKeys, row.keysEnc, keysPlace(row.accountId, row.id));
  return JSON.parse(raw) as Record<string, string>;
}

/** Opens the decrypted per-business webhook token of a payment_gateway_keys row. */
export function openWebhookToken(
  encKeys: Keys,
  row: { id: number; accountId: number; webhookSecretEnc: string },
): string {
  return openValue(encKeys, row.webhookSecretEnc, webhookPlace(row.accountId, row.id));
}

interface Deps {
  pool: Pool;
  redis: Redis;
  keys: Keys;
  send: SendEmail;
  web: { url: string; baseDomain: string };
  hotel: preHandlerAsyncHookHandler;
  now: () => Date;
  skipSecondCode?: boolean;
  paymentGateways?: PaymentGatewayRegistry;
}

export function paymentSettingsRoutes(
  server: FastifyInstance,
  {
    pool,
    redis,
    keys,
    send,
    web,
    hotel,
    now,
    skipSecondCode = false,
    paymentGateways: registry = defaultPaymentGateways(),
  }: Deps,
) {
  const owner = [hotel, requireStaff(pool, 'manageStaff', now)];

  // B135: lists supported gateways plus the current saved payment configuration of this business (7.4.2, 7.4.7, 7.4.9, 7.4.11).
  server.get('/admin/settings/payment/gateways', { preHandler: owner }, async (request) => {
    const accountId = request.accountId as number;
    return withAccount(pool, accountId, async (tx) => {
      const catalog = await tx
        .select()
        .from(paymentGateways)
        .where(eq(paymentGateways.isActive, true))
        .orderBy(asc(paymentGateways.code));
      const [business] = await tx.select({ provider: accounts.paymentProvider }).from(accounts);
      const savedRows = await tx.select().from(paymentGatewayKeys).orderBy(asc(paymentGatewayKeys.gatewayCode));

      const formatSaved = (row: typeof paymentGatewayKeys.$inferSelect) => {
        const token = openWebhookToken(keys, row);
        return {
          gateway: row.gatewayCode,
          environment: row.environment,
          // 7.4.2: return ONLY the last 4 characters of each key, never the secret itself.
          key_hints: row.keyHints,
          webhook_url: webhookUrlFor(web.url, row.gatewayCode, token),
          last_tested_at: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
          last_test_ok: row.lastTestOk,
          last_test_message: row.lastTestMessage,
          last_test_environment: row.lastTestEnvironment,
          updated_at: row.updatedAt.toISOString(),
        };
      };

      const activeRow = business?.provider ? savedRows.find((r) => r.gatewayCode === business.provider) : undefined;
      return {
        gateways: catalog.map((gw) => ({ code: gw.code, name: gw.name, key_fields: gw.keyFields })),
        current: activeRow ? formatSaved(activeRow) : null,
        configured: savedRows.map(formatSaved),
      };
    });
  });

  // Sends a fresh 6-digit email verification code for owners using email 2FA before calling B36 (7.4.1).
  server.post('/admin/settings/payment/code', { preHandler: owner }, async (request, reply) => {
    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    if (!staff.email) return reply.code(409).send({ code: ERROR_CODES.stateNotAllowed });
    const wait = emailWait('paykeys', accountId, staff.email);
    if (!(await takeEmailTurn(redis, wait))) return reply.code(429).send({ code: ERROR_CODES.emailWait });

    const value = String(randomInt(1_000_000)).padStart(6, '0');
    const time = now();
    try {
      await withAccount(pool, accountId, async (tx) => {
        await tx
          .update(authTokens)
          .set({ consumedAt: time })
          .where(
            and(
              eq(authTokens.guardScope, 'staff'),
              eq(authTokens.purpose, 'email_2fa'),
              eq(authTokens.target, staff.email as string),
              isNull(authTokens.consumedAt),
            ),
          );
        await tx.insert(authTokens).values({
          accountId,
          guardScope: 'staff',
          purpose: 'email_2fa',
          target: staff.email as string,
          tokenHash: hashLinkSecret(value),
          expiresAt: new Date(time.getTime() + CODE_LIFE_MS),
        });
      });
      const words = messages(toLanguage(staff.locale)).email;
      await sendStaffEmail({ pool, send }, accountId, 'M11', {
        to: staff.email,
        subject: words.codeSubject,
        text: fill(words.codeText, { code: value }),
      });
      return { sent: true };
    } catch (error) {
      await redis.del(wait);
      throw error;
    }
  });

  // B36: saves encrypted gateway keys after verifying a fresh second factor code (7.4.1, 7.4.2, 7.4.4, 7.4.8, T-159, T-169).
  server.put('/admin/settings/payment', { preHandler: owner }, async (request, reply) => {
    const parsed = saveBody.safeParse(request.body);
    if (!parsed.success) return sendInvalid(reply, fieldsOf(parsed.error));

    const staff = request.staff as Staff;
    const accountId = request.accountId as number;
    const tries = triesOf('paykeys', accountId, nameOf(staff));
    if (!(await takeTry(redis, tries))) return reply.code(429).send({ code: ERROR_CODES.tooManyAttempts });

    const time = now();
    const { environment, gateway, keys: rawKeys, code } = parsed.data;

    const outcome = await withAccount(pool, accountId, async (tx) => {
      const [gw] = await tx
        .select()
        .from(paymentGateways)
        .where(and(eq(paymentGateways.code, gateway), eq(paymentGateways.isActive, true)))
        .limit(1);
      if (!gw) return { status: 400 as const, code: ERROR_CODES.gatewayUnknown };

      const missing = gw.keyFields.filter((field) => !rawKeys[field] || rawKeys[field].trim().length < 5);
      if (missing.length > 0) return { status: 400 as const, fields: missing.map((f) => `keys.${f}`) };

      const [user] = await tx.select().from(users).where(eq(users.id, staff.userId)).for('update');
      if (!user) return { status: 401 as const, code: ERROR_CODES.unauthenticated };

      // 7.4.1 (T-159): require a NEW second factor code. Reused TOTP counters or consumed email codes are refused.
      let verified = false;
      if (user.totpEnabledAt && user.totpSecretEnc) {
        const secret = openValue(keys, user.totpSecretEnc, totpPlace(accountId, user.id));
        const counter = matchTotp(secret, code, time, user.totpLastCounter);
        if (counter !== null) {
          const moved = await tx
            .update(users)
            .set({ totpLastCounter: counter })
            .where(and(eq(users.id, user.id), or(isNull(users.totpLastCounter), lt(users.totpLastCounter, counter))))
            .returning({ id: users.id });
          verified = moved.length > 0;
        }
      } else if (user.email2faEnabledAt && user.email) {
        const [token] = await tx
          .select()
          .from(authTokens)
          .where(
            and(
              eq(authTokens.guardScope, 'staff'),
              eq(authTokens.purpose, 'email_2fa'),
              eq(authTokens.target, user.email),
              isNull(authTokens.consumedAt),
              gt(authTokens.expiresAt, time),
            ),
          )
          .orderBy(desc(authTokens.id))
          .limit(1)
          .for('update');
        if (token) {
          const right = matchesLinkSecret(code, token.tokenHash);
          const attempts = token.attempts + (right ? 0 : 1);
          await tx
            .update(authTokens)
            .set({ attempts, consumedAt: right || attempts >= WRONG_TRIES ? time : null })
            .where(eq(authTokens.id, token.id));
          verified = right;
        }
      } else if (skipSecondCode && code === '000000') {
        // shortcut: allows localhost dev without 2FA configured to save sandbox keys with code 000000; remove in final phase.
        verified = true;
      }

      if (!verified) return { status: 400 as const, code: ERROR_CODES.codeWrong };

      const cleanKeys: Record<string, string> = {};
      const keyHints: Record<string, string> = {};
      for (const field of gw.keyFields) {
        const val = (rawKeys[field] as string).trim();
        cleanKeys[field] = val;
        keyHints[field] = maskSecretHint(val);
      }

      const [existing] = await tx
        .select()
        .from(paymentGatewayKeys)
        .where(eq(paymentGatewayKeys.gatewayCode, gateway))
        .for('update');

      let webhookToken: string;
      if (existing) {
        webhookToken = openWebhookToken(keys, existing);
        await tx
          .update(paymentGatewayKeys)
          .set({
            environment,
            keysEnc: sealValue(keys, JSON.stringify(cleanKeys), keysPlace(accountId, existing.id)),
            keyHints,
            lastTestOk: null,
            lastTestMessage: null,
            lastTestEnvironment: null,
            updatedAt: time,
          })
          .where(eq(paymentGatewayKeys.id, existing.id));
      } else {
        const seq = await tx.execute<{ id: string }>(
          sql`select nextval(pg_get_serial_sequence('payment_gateway_keys', 'id')) as id`,
        );
        const rowId = Number(seq.rows[0]?.id);
        const created = createLinkSecret();
        webhookToken = created.secret;
        await tx.insert(paymentGatewayKeys).values({
          id: rowId,
          accountId,
          gatewayCode: gateway,
          environment,
          keysEnc: sealValue(keys, JSON.stringify(cleanKeys), keysPlace(accountId, rowId)),
          keyHints,
          webhookSecretEnc: sealValue(keys, created.secret, webhookPlace(accountId, rowId)),
          webhookTokenHash: created.hash,
          updatedAt: time,
        });
      }

      await tx.update(accounts).set({ paymentProvider: gateway, updatedAt: time }).where(eq(accounts.id, accountId));

      // 7.4.8 (T-169): activity log records gateway and environment only, NEVER any key value.
      await tx.insert(activityLogs).values({
        accountId,
        actorUserId: staff.userId,
        actorType: 'staff',
        action: 'payment_gateway.changed',
        subjectType: 'account',
        subjectId: accountId,
        metadata: { gateway, environment },
        ipAddress: request.ip,
        createdAt: time,
      });

      const owners = await tx
        .select({ email: users.email, name: users.name, locale: users.preferredLocale })
        .from(users)
        .where(and(eq(users.role, 'owner'), eq(users.isActive, true)));
      const [business] = await tx.select({ timezone: accounts.timezone }).from(accounts);

      return {
        status: 200 as const,
        owners,
        timeZone: business?.timezone ?? 'Asia/Makassar',
        keyHints,
        webhookUrl: webhookUrlFor(web.url, gateway, webhookToken),
      };
    });

    if ('fields' in outcome && outcome.fields) return sendInvalid(reply, outcome.fields);
    if ('code' in outcome && outcome.code) return reply.code(outcome.status).send({ code: outcome.code });
    await clearTries(redis, tries);

    // 7.4.4 (T-159): email M13 to every active owner outside the database transaction.
    const formattedTime = new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: outcome.timeZone,
    }).format(time);

    for (const ownerUser of outcome.owners) {
      if (!ownerUser.email) continue;
      const isId = toLanguage(ownerUser.locale) === 'id';
      const subject = isId ? 'Kunci gerbang pembayaran diubah' : 'Payment gateway keys changed';
      const text = isId
        ? `${staff.name} mengubah kunci gerbang pembayaran (${gateway}, ${environment}) pada ${formattedTime}. Jika Anda tidak menduganya, segera buka Pengaturan dan ganti kunci atau hubungi pemilik lain.`
        : `${staff.name} changed the payment gateway keys (${gateway}, ${environment}) at ${formattedTime}. If you did not expect this, open Settings and replace the keys at once.`;
      await sendStaffEmail({ pool, send }, accountId, 'M13', {
        to: ownerUser.email,
        subject,
        text,
      }).catch((err: Error) => request.log.error({ errorName: err.name }, 'M13 keys changed email failed'));
    }

    return {
      saved: true,
      gateway,
      environment,
      key_hints: outcome.keyHints,
      webhook_url: outcome.webhookUrl,
    };
  });

  // B37: tests the saved keys of the active gateway outside any database transaction (7.4.3, T-159, T-172).
  server.post('/admin/settings/payment/test', { preHandler: owner }, async (request, reply) => {
    const accountId = request.accountId as number;
    const loaded = await withAccount(pool, accountId, async (tx) => {
      const [business] = await tx.select({ provider: accounts.paymentProvider }).from(accounts);
      if (!business?.provider) return null;
      const [row] = await tx
        .select()
        .from(paymentGatewayKeys)
        .where(eq(paymentGatewayKeys.gatewayCode, business.provider))
        .limit(1);
      if (!row) return null;
      return {
        rowId: row.id,
        gateway: row.gatewayCode,
        environment: row.environment as PaymentEnvironment,
        plainKeys: openGatewayKeys(keys, row),
      };
    });

    if (!loaded) return reply.code(400).send({ code: ERROR_CODES.gatewayUnknown });
    const adapter = registry.get(loaded.gateway);
    if (!adapter) return reply.code(400).send({ code: ERROR_CODES.gatewayUnknown });

    const testedAt = now();
    let result: { ok: boolean; message: string };
    try {
      result = await adapter.testKeys(loaded.environment, loaded.plainKeys);
    } catch {
      await withAccount(pool, accountId, (tx) =>
        tx
          .update(paymentGatewayKeys)
          .set({
            lastTestedAt: testedAt,
            lastTestOk: false,
            lastTestMessage: 'The payment gateway does not answer. Try again later.',
            lastTestEnvironment: loaded.environment,
          })
          .where(eq(paymentGatewayKeys.id, loaded.rowId)),
      );
      return reply.code(502).send({ code: ERROR_CODES.paymentProviderDown });
    }

    await withAccount(pool, accountId, (tx) =>
      tx
        .update(paymentGatewayKeys)
        .set({
          lastTestedAt: testedAt,
          lastTestOk: result.ok,
          lastTestMessage: result.message,
          lastTestEnvironment: loaded.environment,
        })
        .where(eq(paymentGatewayKeys.id, loaded.rowId)),
    );

    return result;
  });
}
