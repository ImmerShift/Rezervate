// The only code that takes and frees nights of rooms, so linked rooms always move together (6.2.14 to 6.2.18).
// Closed dates use it now. Room holds and bookings of later build files use it too.
import { nightsBetween } from '@rezervate/domain';
import { and, asc, eq, gte, inArray, isNull, ne, or } from 'drizzle-orm';
import { properties, unitLinks, unitNights, units } from './schema.ts';
import type { Transaction } from './tenant.ts';

type Use =
  | { kind: 'block'; blockId: number }
  | { kind: 'hold'; holdKind: 'web' | 'whatsapp_link' | 'option'; reservationItemId: number; holdExpiresAt: Date }
  | { kind: 'confirmed'; reservationItemId: number };

interface Room {
  accountId: number;
  propertyId: number;
}

/**
 * 1 change of nights or links at a time in a hotel, until the transaction ends. So a check and the write
 * after it see the same nights. The database also refuses a double use (see 0013).
 * shortcut: 1 lock for each hotel, lock only the linked rooms when 1 hotel takes many bookings each second.
 */
export const lockHotel = (tx: Transaction, propertyId: number) =>
  tx.select({ id: properties.id }).from(properties).where(eq(properties.id, propertyId)).for('no key update');

/** The rooms inside this room, or the whole unit around it. */
async function linkedTo(tx: Transaction, unitId: number): Promise<number[]> {
  const links = await tx
    .select()
    .from(unitLinks)
    .where(or(eq(unitLinks.wholeUnitId, unitId), eq(unitLinks.partUnitId, unitId)));
  return links.map((link) => (link.wholeUnitId === unitId ? link.partUnitId : link.wholeUnitId));
}

/**
 * Takes the nights from `from` to the day of departure `to`, for the room and for each linked room.
 * Returns null, or the first taken date. Then it wrote nothing.
 */
export async function takeNights(
  tx: Transaction,
  { accountId, propertyId, unitId, from, to, use }: Room & { unitId: number; from: string; to: string; use: Use },
): Promise<string | null> {
  await lockHotel(tx, propertyId);
  const linked = await linkedTo(tx, unitId);
  const nights = nightsBetween(from, to);
  // Each use of the room blocks it. A linked room is blocked only by its own use: a second room inside
  // a villa does not stop the first one.
  const [taken] = await tx
    .select({ night: unitNights.nightDate })
    .from(unitNights)
    .where(
      and(
        inArray(unitNights.nightDate, nights),
        or(eq(unitNights.unitId, unitId), and(inArray(unitNights.unitId, linked), isNull(unitNights.linkedUnitId))),
      ),
    )
    .orderBy(asc(unitNights.nightDate))
    .limit(1);
  if (taken) return taken.night;
  await tx
    .insert(unitNights)
    .values(
      nights.flatMap((nightDate) => [
        { accountId, unitId, nightDate, ...use },
        ...linked.map((other) => ({ accountId, unitId: other, linkedUnitId: unitId, nightDate, ...use })),
      ]),
    );
  return null;
}

/**
 * Frees the nights of closed dates from today, also in the linked rooms (6.5.3). Past nights stay, because
 * the room was closed on them.
 */
export const openNights = (tx: Transaction, blockId: number, today: string) =>
  tx.delete(unitNights).where(and(eq(unitNights.blockId, blockId), gte(unitNights.nightDate, today)));

/** Frees all direct and linked night rows belonging to one or more reservation items (3.4.26, 3.4.27). */
export const releaseItemNights = (tx: Transaction, reservationItemIds: readonly number[]) =>
  reservationItemIds.length
    ? tx.delete(unitNights).where(inArray(unitNights.reservationItemId, [...reservationItemIds]))
    : Promise.resolve();

/**
 * The first night from today that 1 of the rooms uses, also through a linked room. `bookingsOnly` leaves out
 * closed dates. The lock holds until the change that follows is saved.
 */
export async function firstNightInUse(
  tx: Transaction,
  {
    propertyId,
    unitIds,
    today,
    bookingsOnly = false,
  }: { propertyId: number; unitIds: number[]; today: string; bookingsOnly?: boolean },
): Promise<string | null> {
  await lockHotel(tx, propertyId);
  const [used] = await tx
    .select({ night: unitNights.nightDate })
    .from(unitNights)
    .where(
      and(
        inArray(unitNights.unitId, unitIds),
        gte(unitNights.nightDate, today),
        bookingsOnly ? ne(unitNights.kind, 'block') : undefined,
      ),
    )
    .orderBy(asc(unitNights.nightDate))
    .limit(1);
  return used?.night ?? null;
}

/**
 * Sets the rooms inside a whole unit. An empty list removes the links. `invalid`: a room of a different
 * hotel, a second level, or a room that is in a different villa. `clash`: the first night from today that
 * the whole unit and 1 of the rooms both use (6.2.18).
 */
export async function setRoomsInside(
  tx: Transaction,
  {
    accountId,
    propertyId,
    wholeUnitId,
    partUnitIds,
    today,
  }: Room & { wholeUnitId: number; partUnitIds: number[]; today: string },
): Promise<{ invalid?: true; clash?: string }> {
  await lockHotel(tx, propertyId);
  const parts = [...new Set(partUnitIds)];
  const wanted = [wholeUnitId, ...parts];
  const found = await tx
    .select({ id: units.id })
    .from(units)
    .where(and(eq(units.propertyId, propertyId), inArray(units.id, wanted)));
  const links = await tx.select().from(unitLinks).where(eq(unitLinks.propertyId, propertyId));
  const others = links.filter((link) => link.wholeUnitId !== wholeUnitId);
  const secondLevel =
    parts.length > 0 &&
    (others.some((link) => link.partUnitId === wholeUnitId) ||
      others.some((link) => parts.includes(link.wholeUnitId) || parts.includes(link.partUnitId)));
  if (found.length !== wanted.length || secondLevel) return { invalid: true };

  const direct = await tx
    .select()
    .from(unitNights)
    .where(and(inArray(unitNights.unitId, wanted), isNull(unitNights.linkedUnitId), gte(unitNights.nightDate, today)))
    .orderBy(asc(unitNights.nightDate));
  const wholeNights = new Map(direct.filter((row) => row.unitId === wholeUnitId).map((row) => [row.nightDate, row]));
  const clash = direct.find((row) => row.unitId !== wholeUnitId && wholeNights.has(row.nightDate));
  if (clash) return { clash: clash.nightDate };

  const before = links.filter((link) => link.wholeUnitId === wholeUnitId).map((link) => link.partUnitId);
  // Keep past linked nights as history (6.5.3). Only rebuild links from today onward.
  await tx
    .delete(unitNights)
    .where(
      and(
        gte(unitNights.nightDate, today),
        or(
          and(eq(unitNights.unitId, wholeUnitId), inArray(unitNights.linkedUnitId, before)),
          and(inArray(unitNights.unitId, before), eq(unitNights.linkedUnitId, wholeUnitId)),
        ),
      ),
    );
  await tx.delete(unitLinks).where(eq(unitLinks.wholeUnitId, wholeUnitId));
  if (!parts.length) return {};
  await tx.insert(unitLinks).values(parts.map((partUnitId) => ({ accountId, propertyId, wholeUnitId, partUnitId })));
  const copies = direct.flatMap(({ unitId, nightDate, kind, blockId, holdKind, reservationItemId, holdExpiresAt }) =>
    (unitId === wholeUnitId ? parts : [wholeUnitId]).map((other) => ({
      accountId,
      unitId: other,
      linkedUnitId: unitId,
      nightDate,
      kind,
      blockId,
      holdKind,
      reservationItemId,
      holdExpiresAt,
    })),
  );
  if (copies.length) await tx.insert(unitNights).values(copies);
  return {};
}
