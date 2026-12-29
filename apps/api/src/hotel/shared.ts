// Used by the requests of the hotel setup.
import { activityLogs, type Pool, properties, type Transaction, withAccount } from '@rezervate/db';
import { canSeeHotel } from '@rezervate/domain';
import { ERROR_CODES } from '@rezervate/shared';
import { asc, eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import type { Staff } from '../staff/require-staff.ts';

/** A text field of a form. An empty text removes the value. */
export const optionalText = (most: number) =>
  z
    .string()
    .trim()
    .max(most)
    .transform((value) => value || null);

/** The names of the fields that are not valid, so the form shows a message below each of them (6.1.7). */
export const fieldsOf = (error: z.ZodError): string[] => [
  ...new Set(error.issues.map((issue) => String(issue.path[0]))),
];

/** Sends 400 with the field names that failed validation. */
export const sendInvalid = (reply: FastifyReply, fields: readonly unknown[]) =>
  reply.code(400).send({ code: ERROR_CODES.validationFailed, details: { fields } });

/** True when PostgreSQL refused an insert or update because a unique key already exists. */
export const isDuplicate = (error: unknown): boolean =>
  (error as { cause?: { code?: string } }).cause?.code === '23505';

/** Reads a list for the staff member's current hotel, or null when they can see no hotel. */
export const listForCurrentHotel = <T>(
  pool: Pool,
  request: { accountId?: number | null; staff?: Staff | null },
  find: (tx: Transaction, propertyId: number) => Promise<T>,
) =>
  withAccount(pool, request.accountId as number, async (tx) => {
    const current = await currentHotel(tx, request.staff as Staff);
    return current ? { hotel: current, found: await find(tx, current.id) } : null;
  });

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

/** A date of a room, a price or a limit. A date far outside these years breaks the date arithmetic. */
export const day = z.iso.date().refine((date) => date >= '2020-01-01' && date <= '2100-12-31');

type Subject =
  | 'account'
  | 'property'
  | 'room_type'
  | 'room'
  | 'closed_dates'
  | 'season'
  | 'cancel_rule'
  | 'rate_plan'
  | 'house_rules'
  | 'extra'
  | 'voucher'
  | 'photo'
  | 'department_routing'
  | 'iot_integration';

/**
 * Keeps who changed which value, when, from what and to what (7.2.8). It writes only the values that
 * differ, and nothing when no value differs. Never give it a password, a key or guest data.
 */
export async function recordChange(
  tx: Transaction,
  request: FastifyRequest,
  { action, subject, id }: { action: string; subject: Subject; id: number },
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
