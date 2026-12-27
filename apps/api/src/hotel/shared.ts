// Used by the requests of the hotel setup.
import { activityLogs, properties, type Transaction } from '@rezervate/db';
import { canSeeHotel } from '@rezervate/domain';
import { asc, eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { Staff } from '../staff/require-staff.ts';

const hotelsOf = async (tx: Transaction, staff: Staff) => {
  const all = await tx.select().from(properties).where(eq(properties.isActive, true)).orderBy(asc(properties.id));
  return all.filter(({ id }) => canSeeHotel(staff.propertyScope, id));
};

/** The hotel that the person works on now (7.2.6). Undefined when the person can see no hotel. */
export async function currentHotel(tx: Transaction, staff: Staff) {
  const mine = await hotelsOf(tx, staff);
  return mine.find(({ id }) => id === staff.activePropertyId) ?? mine[0];
}

/**
 * The hotel of a form. A change names it, because a second tab can change the current hotel while the
 * form is open.
 */
export async function namedHotel(tx: Transaction, staff: Staff, propertyId: number) {
  return (await hotelsOf(tx, staff)).find(({ id }) => id === propertyId);
}

/**
 * Keeps who changed which value, when, from what and to what (7.2.8). It writes only the values that
 * differ, and nothing when no value differs. Never give it a password, a key or guest data.
 */
export async function recordChange(
  tx: Transaction,
  request: FastifyRequest,
  { action, subject, id }: { action: string; subject: 'account' | 'property'; id: number },
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  const changed: Record<string, { old: unknown; new: unknown }> = {};
  for (const [key, value] of Object.entries(after)) {
    const old = before[key] ?? null;
    const next = value ?? null;
    if (JSON.stringify(old) !== JSON.stringify(next)) changed[key] = { old, new: next };
  }
  if (!Object.keys(changed).length) return;
  await tx.insert(activityLogs).values({
    accountId: request.accountId as number,
    actorUserId: request.staff?.userId,
    action,
    subjectType: subject,
    subjectId: id,
    metadata: changed,
  });
}
