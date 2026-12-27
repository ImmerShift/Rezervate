// Staff sessions (26.4). The cookie holds a random value. The database holds only its SHA-256 value.
import { createLinkSecret, hashLinkSecret, type Transaction, userSessions, users } from '@rezervate/db';
import { and, eq } from 'drizzle-orm';

/** The name "__Host-" makes the browser keep the cookie for this exact web address only. */
export const COOKIE = '__Host-staff';

const HOUR = 60 * 60 * 1000;
export const SESSION_LIFE_MS = 7 * 24 * HOUR;
export const SESSION_IDLE_MS = 12 * HOUR;
/** Time to enter the second code after the password. */
export const SECOND_CODE_LIFE_MS = 15 * 60 * 1000;

/** Scripts cannot read it, it goes only over HTTPS, and other websites cannot send it (26.4.3). */
export const sessionCookie = (value: string, maxAgeMs: number) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAgeMs / 1000}; HttpOnly; Secure; SameSite=Strict`;

export function readCookie(header: string | undefined): string | undefined {
  const pair = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1) || undefined;
}

/** A new password gives a different value, so each older session ends (26.5.2). */
export const passwordSig = (passwordHash: string) => hashLinkSecret(passwordHash);

export async function startSession(
  tx: Transaction,
  input: {
    accountId: number;
    userId: number;
    passwordHash: string;
    complete: boolean;
    ipAddress: string | null;
    userAgent: string | undefined;
    now: Date;
  },
): Promise<string> {
  const { secret, hash } = createLinkSecret();
  const { now, complete, passwordHash, userAgent, ...rest } = input;
  await tx.insert(userSessions).values({
    ...rest,
    id: hash,
    passwordSig: passwordSig(passwordHash),
    twoFactorVerifiedAt: complete ? now : null,
    userAgent: userAgent?.slice(0, 500),
    expiresAt: new Date(now.getTime() + (complete ? SESSION_LIFE_MS : SECOND_CODE_LIFE_MS)),
    lastActiveAt: now,
  });
  return secret;
}

export async function endSession(tx: Transaction, cookie: string): Promise<void> {
  await tx.delete(userSessions).where(eq(userSessions.id, hashLinkSecret(cookie)));
}

// shortcut: a session that nobody uses again stays in the table. A timed job removes old rows in build file 22.
/** The session and its user, or null. A session that ended is removed. */
export async function readSession(tx: Transaction, cookie: string, now: Date) {
  const [found] = await tx
    .select({ session: userSessions, user: users })
    .from(userSessions)
    .innerJoin(users, and(eq(users.accountId, userSessions.accountId), eq(users.id, userSessions.userId)))
    .where(eq(userSessions.id, hashLinkSecret(cookie)));
  if (!found) return null;

  const { session, user } = found;
  const idle = now.getTime() - session.lastActiveAt.getTime();
  const ended =
    !user.isActive ||
    !user.passwordHash ||
    session.passwordSig !== passwordSig(user.passwordHash) ||
    now >= session.expiresAt ||
    idle >= SESSION_IDLE_MS;
  if (ended) {
    await endSession(tx, cookie);
    return null;
  }
  // 1 write each minute is enough to measure 12 hours.
  if (idle > 60_000) await tx.update(userSessions).set({ lastActiveAt: now }).where(eq(userSessions.id, session.id));
  return found;
}
