// Reads the stored values of a price, so the rate grid and the later search give the same answer (3.8).
// The rules themselves are in packages/domain.
import {
  accounts,
  blocks,
  dateOverrides,
  seasonRates,
  seasons,
  type Transaction,
  unitNights,
  units,
  unitTypes,
  weekdayRules,
} from '@rezervate/db';
import { type Change, coveringSeason, type NightInput, nightPrice, weekdayOf } from '@rezervate/domain';
import { and, asc, between, eq, gte, inArray, lte } from 'drizzle-orm';

/** The active rooms of a hotel with the prices of their room types. */
export const pricedRooms = (tx: Transaction, propertyId: number) =>
  tx
    .select({
      id: units.id,
      name: units.name,
      typeId: unitTypes.id,
      type: unitTypes.name,
      base: unitTypes.baseRateIdr,
      minNights: unitTypes.defaultMinNights,
      floor: units.floorRateIdr,
      ceiling: units.ceilingRateIdr,
    })
    .from(units)
    .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
    .where(and(eq(units.propertyId, propertyId), eq(units.isActive, true), eq(unitTypes.isActive, true)))
    .orderBy(asc(unitTypes.code), asc(units.code));

export type PricedRoom = Awaited<ReturnType<typeof pricedRooms>>[number];

/** The rounding of the hotel (3.8.6). */
export async function priceStep(tx: Transaction): Promise<Pick<NightInput, 'step' | 'rounding'>> {
  const [business] = await tx.select({ step: accounts.roundingStepIdr, mode: accounts.roundingMode }).from(accounts);
  return { step: business?.step ?? 1000, rounding: (business?.mode ?? 'nearest') as NightInput['rounding'] };
}

export const NO_CHANGE: Change = { type: 'none', value: 0 };

/** Each night of each room, with its price before the rate plan and its sale limits. */
export async function priceNights(
  tx: Transaction,
  propertyId: number,
  rooms: readonly PricedRoom[],
  dates: readonly string[],
) {
  const ids = rooms.map((room) => room.id);
  const [first = '', last = ''] = [dates[0], dates.at(-1)];
  const rounding = await priceStep(tx);
  const rates = await tx
    .select({
      unitId: seasonRates.unitId,
      price: seasonRates.nightlyRateIdr,
      minNights: seasonRates.minNights,
      id: seasons.id,
      name: seasons.name,
      priority: seasons.priority,
      start: seasons.startDate,
      end: seasons.endDate,
    })
    .from(seasonRates)
    .innerJoin(seasons, eq(seasons.id, seasonRates.seasonId))
    .where(and(eq(seasons.propertyId, propertyId), lte(seasons.startDate, last), gte(seasons.endDate, first)));
  const dated = await tx
    .select()
    .from(dateOverrides)
    .where(and(inArray(dateOverrides.unitId, ids), between(dateOverrides.nightDate, first, last)));
  const weekdays = await tx.select().from(weekdayRules).where(inArray(weekdayRules.unitId, ids));
  const used = await tx
    .select({
      unitId: unitNights.unitId,
      date: unitNights.nightDate,
      kind: unitNights.kind,
      reason: blocks.blockType,
    })
    .from(unitNights)
    .leftJoin(blocks, eq(blocks.id, unitNights.blockId))
    .where(and(inArray(unitNights.unitId, ids), between(unitNights.nightDate, first, last)));

  const key = (unitId: number, date: string | number) => `${unitId} ${date}`;
  const datedBy = new Map(dated.map((row) => [key(row.unitId, row.nightDate), row]));
  const weekdayBy = new Map(weekdays.map((row) => [key(row.unitId, row.weekday), row]));
  // A linked villa can hold both a booking and a maintenance block on 1 night. Show booking first.
  const rank = { block: 1, hold: 2, confirmed: 3 } as const;
  const usedBy = new Map<string, (typeof used)[number]>();
  for (const row of used) {
    const at = key(row.unitId, row.date);
    const prev = usedBy.get(at);
    if (!prev || rank[row.kind] > rank[prev.kind]) usedBy.set(at, row);
  }

  return rooms.map((room) => {
    const mine = rates.filter((rate) => rate.unitId === room.id);
    return {
      ...room,
      nights: dates.map((date) => {
        const own = datedBy.get(key(room.id, date));
        const weekday = weekdayBy.get(key(room.id, weekdayOf(date)));
        const taken = usedBy.get(key(room.id, date));
        const { price, source, season } = nightPrice({
          ...rounding,
          date,
          base: room.base,
          datePrice: own?.nightlyRateIdr ?? null,
          seasons: mine,
          weekday: weekday ? { type: weekday.adjustmentType, value: weekday.adjustmentValue } : NO_CHANGE,
          rate: NO_CHANGE,
          floor: room.floor,
          ceiling: room.ceiling,
        });
        return {
          date,
          price_idr: price,
          source,
          season_name: season,
          min_nights: own?.minNights ?? coveringSeason(mine, date)?.minNights ?? room.minNights,
          min_stay_through: own?.minStayThrough ?? null,
          max_nights: own?.maxNights ?? null,
          closed_to_arrival: (own?.closedToArrival ?? false) || weekday?.arrivalAllowed === false,
          closed_to_departure: own?.closedToDeparture ?? false,
          stop_sell: own?.stopSell ?? false,
          used_by: !taken ? null : taken.kind === 'confirmed' ? ('booking' as const) : (taken.kind as 'hold' | 'block'),
          reason: taken?.reason ?? null,
          note: own?.note ?? null,
        };
      }),
    };
  });
}
