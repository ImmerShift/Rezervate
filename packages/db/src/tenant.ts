import { and, asc, eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { hashLinkSecret } from './link-secret.ts';
import { accounts, guests, iotIntegrations, messageProviderWebhooks, paymentGatewayKeys } from './schema.ts';
import { inTransaction } from './transaction-scope.ts';

export type Transaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/**
 * Runs 1 transaction on a connection of its own. Code that keeps `tx` and uses it later gets an error,
 * so a late query can never run inside the transaction of another business.
 */
async function transactionOnOwnConnection<T>(pool: pg.Pool, work: (tx: Transaction) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  // The pool listens for errors only while a connection waits. Without this listener, a database restart
  // during a request stops the whole program.
  const lost = (error: Error) => console.error(`Database connection lost: ${error.message}`);
  client.on('error', lost);
  let ended = false;
  let failed = true;
  // pg reads `this` inside query, so it is bound to the connection.
  const query = client.query.bind(client) as (...all: unknown[]) => unknown;
  const guarded = {
    query: (...args: unknown[]) =>
      ended
        ? Promise.reject(new Error('This transaction ended. Do not keep tx or leave a query running.'))
        : query(...args),
  };
  try {
    const result = await drizzle({ client: guarded as unknown as pg.PoolClient }).transaction(work);
    failed = false;
    return result;
  } finally {
    ended = true;
    // After a failure the connection is closed, not used again.
    client.release(failed);
    client.off('error', lost);
  }
}

/**
 * The only way to read or write hotel data. The row rules show only the rows of this business.
 * The business number must come from the web address, a signed link or a key (24.2.2), never from typed input.
 */
export function withAccount<T>(pool: pg.Pool, accountId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
  if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new Error('A business number is required.');
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      // true: the value ends with this transaction, so the next user of the connection does not get it.
      await tx.execute(sql`select set_config('app.current_account_id', ${String(accountId)}, true)`);
      return work(tx);
    }),
  );
}

// Names that belong to the service and can never be the address of a hotel.
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'team', 'mail', 'status', 'support']);

/** Reads the web address. An address under our own domain can only match a slug, never a custom domain. */
export function parseHost(hostname: string, baseDomain: string): { slug: string } | { domain: string } | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!/^[a-z0-9.-]{1,255}$/.test(host) || host === baseDomain) return null;
  if (!host.endsWith(`.${baseDomain}`)) return { domain: host };

  const slug = host.slice(0, -(baseDomain.length + 1));
  return slug.includes('.') || RESERVED.has(slug) ? null : { slug };
}

export async function findAccountByHost(pool: pg.Pool, hostname: string, baseDomain: string): Promise<number | null> {
  const address = parseHost(hostname, baseDomain);
  if (!address) return null;
  const [setting, value, column] =
    'slug' in address
      ? (['app.lookup_slug', address.slug, accounts.slug] as const)
      : (['app.lookup_domain', address.domain, accounts.customDomain] as const);

  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config(${setting}, ${value}, true)`);
      const [account] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(column, value), eq(accounts.isActive, true)));
      return account?.id ?? null;
    }),
  );
}

/**
 * Resolves the single business gateway key row for an inbound webhook token (7.4.7, H01).
 * Uses transaction-local RLS lookup by SHA-256 hash so no other business row is visible.
 */
export async function findGatewayKeyByWebhookToken(
  pool: pg.Pool,
  gatewayCode: string,
  businessToken: string,
): Promise<typeof paymentGatewayKeys.$inferSelect | null> {
  if (!gatewayCode || !businessToken || businessToken.length > 200) return null;
  const hash = hashLinkSecret(businessToken);
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config('app.lookup_webhook_hash', ${hash}, true)`);
      const [row] = await tx
        .select()
        .from(paymentGatewayKeys)
        .where(and(eq(paymentGatewayKeys.gatewayCode, gatewayCode), eq(paymentGatewayKeys.webhookTokenHash, hash)))
        .limit(1);
      return row ?? null;
    }),
  );
}

/**
 * Resolves the single business IoT integration row for an inbound sensor or FIAS Edge Bridge webhook token.
 */
export async function findIotIntegrationByWebhookToken(
  pool: pg.Pool,
  provider: string,
  businessToken: string,
): Promise<typeof iotIntegrations.$inferSelect | null> {
  if (!provider || !businessToken || businessToken.length > 200) return null;
  const hash = hashLinkSecret(businessToken);
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config('app.lookup_iot_webhook_hash', ${hash}, true)`);
      const [row] = await tx
        .select()
        .from(iotIntegrations)
        .where(
          and(
            eq(iotIntegrations.provider, provider),
            eq(iotIntegrations.webhookTokenHash, hash),
            eq(iotIntegrations.isActive, true),
          ),
        )
        .limit(1);
      return row ?? null;
    }),
  );
}

/**
 * Resolves the single guest row matching a public marketing opt-out stop token (23.5.9, F09).
 */
export async function findGuestByStopToken(
  pool: pg.Pool,
  token: string,
): Promise<{ id: number; accountId: number; email: string | null; marketingOptedOutAt: Date | null } | null> {
  if (!token || token.length < 16 || token.length > 200) return null;
  const hash = hashLinkSecret(token);
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config('app.lookup_stop_token_hash', ${hash}, true)`);
      const [row] = await tx
        .select({
          id: guests.id,
          accountId: guests.accountId,
          email: guests.email,
          marketingOptedOutAt: guests.marketingOptedOutAt,
        })
        .from(guests)
        .where(eq(guests.marketingStopTokenHash, hash))
        .limit(1);
      return row ?? null;
    }),
  );
}

/**
 * Resolves the single message status webhook configuration row for an inbound provider callback token (23.2.11, F08).
 */
export async function findMessageWebhookByToken(
  pool: pg.Pool,
  token: string,
): Promise<typeof messageProviderWebhooks.$inferSelect | null> {
  if (!token || token.length < 16 || token.length > 200) return null;
  const hash = hashLinkSecret(token);
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config('app.lookup_message_webhook_hash', ${hash}, true)`);
      const [row] = await tx
        .select()
        .from(messageProviderWebhooks)
        .where(eq(messageProviderWebhooks.webhookTokenHash, hash))
        .limit(1);
      return row ?? null;
    }),
  );
}

/** Lists active account IDs for background maintenance jobs. Returns IDs only; each job runs in withAccount. */
export async function listActiveAccountIds(pool: pg.Pool): Promise<number[]> {
  return inTransaction(() =>
    transactionOnOwnConnection(pool, async (tx) => {
      await tx.execute(sql`select set_config('app.lookup_active_accounts', 'true', true)`);
      const rows = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(eq(accounts.isActive, true))
        .orderBy(asc(accounts.id));
      return rows.map((row) => row.id);
    }),
  );
}
