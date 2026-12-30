// For tests only: a server with 2 invented businesses and 1 signed in person of each role in the first one.
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createTestDatabase, readKeys, withAccount } from '@rezervate/db';
import { ROLES, type Role } from '@rezervate/domain';
import {
  createLocalFileStore,
  type Email,
  type PaymentGatewayRegistry,
  type SendEmail,
  type SendWhatsApp,
  type WhatsAppMessage,
} from '@rezervate/integrations';
import { readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { buildServer } from './server.ts';
import { COOKIE, startSession } from './staff/sessions.ts';

export async function startTestServer(
  now: () => Date = () => new Date(),
  options: {
    paymentGateways?: PaymentGatewayRegistry;
    skipSecondCode?: boolean;
    withSampleBooking?: boolean;
    renderReceiptPdf?: (input: import('@rezervate/domain').ReceiptPdfInput) => Uint8Array;
    sendEmail?: SendEmail;
    sendWhatsApp?: SendWhatsApp;
    linkSigningKey?: string;
    logger?: import('fastify').FastifyServerOptions['logger'];
  } = {},
) {
  const redis = new Redis(readSettings({ REDIS_URL: redisUrl }).REDIS_URL, { maxRetriesPerRequest: 1 });
  const database = await createTestDatabase();
  const a = await database.addBusiness('hotel-a', null, { withSampleBooking: options.withSampleBooking ?? true });
  const b = await database.addBusiness('hotel-b');

  /** Runs 1 statement as the table owner, with the row rules of the business. */
  async function sql(statement: string, values: unknown[] = [], business = a.accountId) {
    const client = await database.migrator.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(business)]);
      const result = await client.query(statement, values);
      await client.query('COMMIT');
      return result.rows;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  const cookies: Partial<Record<Role, string>> = {};
  for (const role of ROLES) {
    const [row] = await sql(
      `INSERT INTO users (account_id, name, email, role, password_hash, email_2fa_enabled_at)
       VALUES ($1, $2, $3, $2, 'none', NOW()) RETURNING id`,
      [a.accountId, role, `${role}@example.test`],
    );
    const value = await withAccount(database.pool, a.accountId, (tx) =>
      startSession(tx, {
        accountId: a.accountId,
        userId: Number(row.id),
        passwordHash: 'none',
        complete: true,
        ipAddress: null,
        userAgent: 'test',
        now: now(),
      }),
    );
    cookies[role] = `${COOKIE}=${value}`;
  }

  const folder = await mkdtemp(path.join(tmpdir(), 'rzv-api-'));
  const sent: Email[] = [];
  const sentWhatsApp: WhatsAppMessage[] = [];
  const encKeys = readKeys(`1:${randomBytes(32).toString('base64')}`);
  const server = buildServer({
    version: 'test',
    checks: [],
    ...(options.logger !== undefined ? { logger: options.logger } : {}),
    staff: {
      pool: database.pool,
      redis,
      baseDomain: 'rezervate.test',
      webUrl: 'https://rezervate.test',
      keys: encKeys,
      ...(options.linkSigningKey ? { linkSigningKey: options.linkSigningKey } : {}),
      send:
        options.sendEmail ??
        (async (message) => {
          sent.push(message);
          return { providerMessageId: `test-email-${sent.length}` };
        }),
      sendWhatsApp:
        options.sendWhatsApp ??
        (async (message) => {
          sentWhatsApp.push(message);
          return { providerMessageId: `test-wa-${sentWhatsApp.length}` };
        }),
      files: createLocalFileStore(folder),
      now,
      ...(options.paymentGateways ? { paymentGateways: options.paymentGateways } : {}),
      ...(options.skipSecondCode !== undefined ? { skipSecondCode: options.skipSecondCode } : {}),
      ...(options.renderReceiptPdf ? { renderReceiptPdf: options.renderReceiptPdf } : {}),
    },
  });
  await server.ready();

  return {
    database,
    redis,
    keys: encKeys,
    sent,
    sentWhatsApp,
    a,
    b,
    sql,
    async ask(
      role: Role | null,
      method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
      url: string,
      body?: object,
      host = 'hotel-a',
      extraHeaders?: Record<string, string>,
    ) {
      // A form with a file goes out as a browser sends it.
      const form = body instanceof FormData ? new Response(body) : null;
      return server.inject({
        method,
        url,
        headers: {
          host: `${host}.rezervate.test`,
          ...(role ? { cookie: cookies[role] } : {}),
          ...(form ? { 'content-type': form.headers.get('content-type') as string } : {}),
          ...extraHeaders,
        },
        ...(body ? { payload: form ? Buffer.from(await form.arrayBuffer()) : body } : {}),
      });
    },
    async stop() {
      await server.close();
      await database.drop();
      redis.disconnect();
      await rm(folder, { recursive: true, force: true });
    },
  };
}
