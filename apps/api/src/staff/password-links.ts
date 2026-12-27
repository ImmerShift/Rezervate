// The one time link that lets a person set a password (26.2.2, 26.3.13).
import { accounts, authTokens, createLinkSecret, type Transaction } from '@rezervate/db';
import { and, eq, isNull } from 'drizzle-orm';

export const INVITE_LIFE_MS = 72 * 60 * 60 * 1000;
export const RESET_LIFE_MS = 60 * 60 * 1000;

/** Guests get links of the same kind later, so each search names the staff. */
export const staffPasswordLink = and(eq(authTokens.guardScope, 'staff'), eq(authTokens.purpose, 'password_reset'));

/** Ends each open link of an address. */
export async function endLinks(tx: Transaction, email: string, now: Date) {
  await tx
    .update(authTokens)
    .set({ consumedAt: now })
    .where(and(staffPasswordLink, eq(authTokens.target, email), isNull(authTokens.consumedAt)));
}

/**
 * Makes a new link. The caller ends the earlier ones when the new one must replace them (26.2.9).
 * A request for a password link does not: a stranger could then end each link before the person uses it.
 * The address comes from the database and the settings, never from the request.
 * The secret is after "#", so it does not go to a server or into a record of requests.
 */
export async function newLink(
  tx: Transaction,
  { accountId, email, expiresAt }: { accountId: number; email: string; expiresAt: Date },
  web: { url: string; baseDomain: string },
): Promise<string> {
  const { secret, hash } = createLinkSecret();
  await tx.insert(authTokens).values({
    accountId,
    guardScope: 'staff',
    purpose: 'password_reset',
    target: email,
    tokenHash: hash,
    expiresAt,
  });
  const [hotel] = await tx.select({ slug: accounts.slug }).from(accounts);
  const address = new URL('/admin/set-password', web.url);
  // Never the own web address of the business: its domain can end and get a new holder, who would then
  // read the secret. shortcut: use it again when a job checks the DNS record each day.
  address.hostname = `${hotel?.slug}.${web.baseDomain}`;
  address.hash = secret;
  return address.toString();
}
