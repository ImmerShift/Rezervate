// What occupies each room around a stay. Search and booking use the same list, so they agree (3.4.27).
import { reservationItems, reservations, type Transaction, unitLinks, unitNights } from '@rezervate/db';
import { addDays, type UnitSpan } from '@rezervate/domain';
import { and, between, eq, gt, inArray, lt, ne, or } from 'drizzle-orm';

export async function loadRoomSpans(
  tx: Transaction,
  input: { propertyId: number; unitIds: number[]; checkIn: string; checkOut: string; now: Date },
): Promise<UnitSpan[]> {
  const unitIds = input.unitIds;
  // Active linked units (a room with unit_links cannot safely be shuffled blindly without checking links).
  const linkRows = await tx.select().from(unitLinks).where(eq(unitLinks.propertyId, input.propertyId));
  const linkedUnitSet = new Set<number>();
  for (const link of linkRows) {
    linkedUnitSet.add(link.wholeUnitId);
    linkedUnitSet.add(link.partUnitId);
  }

  // Active bookings that overlap a date range, for pooled room moves (3.4.27).
  const itemsBetween = (from: string, to: string) =>
    tx
      .select({
        id: reservationItems.id,
        unitId: reservationItems.unitId,
        unitTypeId: reservationItems.unitTypeId,
        roomAssignedAt: reservationItems.roomAssignedAt,
        roomLocked: reservationItems.roomLocked,
        checkIn: reservationItems.checkIn,
        checkOut: reservationItems.checkOut,
        reservationStatus: reservations.status,
        holdExpiresAt: reservations.holdExpiresAt,
      })
      .from(reservationItems)
      .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
      .where(
        and(
          eq(reservations.propertyId, input.propertyId),
          eq(reservationItems.status, 'active'),
          lt(reservationItems.checkIn, to),
          gt(reservationItems.checkOut, from),
          or(
            eq(reservations.status, 'confirmed'),
            eq(reservations.status, 'checked_in'),
            and(eq(reservations.status, 'hold'), gt(reservations.holdExpiresAt, input.now)),
          ),
        ),
      );

  // A booking that moves must fit in its new room for all of its own nights, also those outside
  // the new stay. So first find the longest reach of the bookings in the way, then load that range.
  const inTheWay = await itemsBetween(input.checkIn, input.checkOut);
  const from = [input.checkIn, ...inTheWay.map((item) => item.checkIn)].sort()[0] as string;
  const to = [input.checkOut, ...inTheWay.map((item) => item.checkOut)].sort().at(-1) as string;
  const activeItemRows = await itemsBetween(from, to);

  // Unexpired occupancy nights across the same range.
  const activeNightRows = await tx
    .select({
      unitId: unitNights.unitId,
      date: unitNights.nightDate,
      kind: unitNights.kind,
      linkedUnitId: unitNights.linkedUnitId,
      reservationItemId: unitNights.reservationItemId,
    })
    .from(unitNights)
    .where(
      and(
        inArray(unitNights.unitId, unitIds),
        between(unitNights.nightDate, from, addDays(to, -1)),
        or(ne(unitNights.kind, 'hold'), gt(unitNights.holdExpiresAt, input.now)),
      ),
    );

  const allSpans: UnitSpan[] = [];
  const itemUnitMap = new Map<number, number>();
  for (const item of activeItemRows) {
    itemUnitMap.set(item.id, item.unitId);
    allSpans.push({
      reservationItemId: item.id,
      unitId: item.unitId,
      checkIn: item.checkIn,
      checkOut: item.checkOut,
      // Movable only if room is not fixed/locked by staff and unit has no linked-room constraints (3.4.27, IMP-3.6).
      movable: item.roomAssignedAt === null && !item.roomLocked && !linkedUnitSet.has(item.unitId),
    });
  }
  // Add non-item nights (blocks & linked shadow nights) as immovable 1-night spans.
  for (const night of activeNightRows) {
    if (night.reservationItemId !== null && night.linkedUnitId === null && itemUnitMap.has(night.reservationItemId)) {
      continue;
    }
    allSpans.push({
      reservationItemId: null,
      unitId: night.unitId,
      checkIn: night.date,
      checkOut: addDays(night.date, 1),
      movable: false,
    });
  }

  return allSpans;
}
