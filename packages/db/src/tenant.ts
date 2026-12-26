import { and, eq, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { accounts } from './schema.ts';
import { inTransaction } from './transaction-scope.ts';

export type Transaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/**
 * The only way to read or write hotel data. The row rules show only the rows of this business.
 * The business number must come from the web address, a signed link or a key (24.2.2), never from typed input.
 */
export function withAccount<T>(pool: pg.Pool, accountId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
  if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new Error('A business number is required.');
  return inTransaction(() =>
    drizzle(pool).transaction(async (tx) => {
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
    drizzle(pool).transaction(async (tx) => {
      await tx.execute(sql`select set_config(${setting}, ${value}, true)`);
      const [account] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(column, value), eq(accounts.isActive, true)));
      return account?.id ?? null;
    }),
  );
}
