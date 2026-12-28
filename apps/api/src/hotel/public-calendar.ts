// Loads room prices, rules and occupancy for request A18 (GET /public/calendar).
import {
  accounts,
  dateOverrides,
  ratePlans,
  seasonRates,
  seasons,
  type Transaction,
  unitNights,
  unitRatePlans,
  units,
  unitTypes,
  weekdayRules,
} from '@rezervate/db';
import {
  type CalendarDay,
  type CalendarOverride,
  type CalendarPlan,
  type CalendarRoom,
  type Change,
  calendarDays,
  calendarRange,
  type NightInput,
  percentValue,
  type TaxRules,
  todayIn,
} from '@rezervate/domain';
import { and, between, eq, gte, inArray, lte } from 'drizzle-orm';

export interface CalendarRequest {
  propertyId: number;
  takesBookings: boolean;
  from: string;
  months: number;
  offerId?: string | undefined;
  now: Date;
}

/** Parses "type:12" or "room:34" from query param offer_id. */
function parseOffer(offerId?: string): { kind: 'type' | 'room'; id: number } | null {
  if (!offerId) return null;
  const [kind, raw] = offerId.split(':');
  const id = Number(raw);
  if ((kind !== 'type' && kind !== 'room') || !Number.isSafeInteger(id) || id <= 0) return null;
  return { kind, id };
}

/** Computes calendar days for one hotel using the shared domain 3.8 rules. */
export async function loadPublicCalendar(tx: Transaction, input: CalendarRequest): Promise<CalendarDay[]> {
  const [business] = await tx
    .select({
      timezone: accounts.timezone,
      roundingStepIdr: accounts.roundingStepIdr,
      roundingMode: accounts.roundingMode,
      serviceChargePercent: accounts.serviceChargePercent,
      taxPercent: accounts.taxPercent,
      taxMode: accounts.taxMode,
      taxCompoundsOnService: accounts.taxCompoundsOnService,
    })
    .from(accounts);
  const today = todayIn(business?.timezone ?? 'Asia/Makassar', input.now);
  const dates = calendarRange(input.from, input.months);
  const rounding: Pick<NightInput, 'step' | 'rounding'> = {
    step: business?.roundingStepIdr ?? 1000,
    rounding: (business?.roundingMode ?? 'nearest') as NightInput['rounding'],
  };
  const tax: TaxRules = {
    serviceCharge: percentValue(business?.serviceChargePercent ?? '0') ?? 0,
    tax: percentValue(business?.taxPercent ?? '0') ?? 0,
    mode: (business?.taxMode ?? 'added') as TaxRules['mode'],
    taxOnService: business?.taxCompoundsOnService ?? true,
  };

  if (!input.takesBookings || !dates.length) {
    return calendarDays({ today, dates, rounding, tax, rooms: [] });
  }

  const offer = parseOffer(input.offerId);
  const roomRows = await tx
    .select({
      id: units.id,
      base: unitTypes.baseRateIdr,
      cleaningFee: unitTypes.cleaningFeeIdr,
      defaultMinNights: unitTypes.defaultMinNights,
      floor: units.floorRateIdr,
      ceiling: units.ceilingRateIdr,
    })
    .from(units)
    .innerJoin(unitTypes, eq(unitTypes.id, units.unitTypeId))
    .where(
      and(
        eq(units.propertyId, input.propertyId),
        eq(units.isActive, true),
        eq(units.bookableOnline, true),
        eq(unitTypes.isActive, true),
        offer?.kind === 'type' ? eq(unitTypes.id, offer.id) : undefined,
        offer?.kind === 'room' ? eq(units.id, offer.id) : undefined,
      ),
    );
  if (!roomRows.length) return calendarDays({ today, dates, rounding, tax, rooms: [] });

  const ids = roomRows.map((room) => room.id);
  const first = dates[0] as string;
  const last = dates.at(-1) as string;

  const planRows = await tx
    .select({
      unitId: unitRatePlans.unitId,
      derivationType: ratePlans.derivationType,
      derivationValue: ratePlans.derivationValue,
      minNights: ratePlans.minNights,
      advanceDays: ratePlans.advancePurchaseMinDays,
      bookingFrom: ratePlans.bookingFrom,
      bookingUntil: ratePlans.bookingUntil,
      stayFrom: ratePlans.stayFrom,
      stayUntil: ratePlans.stayUntil,
    })
    .from(unitRatePlans)
    .innerJoin(ratePlans, eq(ratePlans.id, unitRatePlans.ratePlanId))
    .where(
      and(
        eq(ratePlans.propertyId, input.propertyId),
        eq(ratePlans.isActive, true),
        eq(ratePlans.isPublic, true),
        inArray(unitRatePlans.unitId, ids),
      ),
    );

  const seasonRows = await tx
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
    .where(
      and(
        eq(seasons.propertyId, input.propertyId),
        inArray(seasonRates.unitId, ids),
        lte(seasons.startDate, last),
        gte(seasons.endDate, first),
      ),
    );

  const overrideRows = await tx
    .select()
    .from(dateOverrides)
    .where(and(inArray(dateOverrides.unitId, ids), between(dateOverrides.nightDate, first, last)));

  const weekdayRows = await tx.select().from(weekdayRules).where(inArray(weekdayRules.unitId, ids));

  const nightRows = await tx
    .select({ unitId: unitNights.unitId, date: unitNights.nightDate })
    .from(unitNights)
    .where(and(inArray(unitNights.unitId, ids), between(unitNights.nightDate, first, last)));

  const rooms: CalendarRoom[] = roomRows.map((room) => {
    const overrides = new Map<string, CalendarOverride>();
    for (const row of overrideRows) {
      if (row.unitId !== room.id) continue;
      overrides.set(row.nightDate, {
        nightlyRateIdr: row.nightlyRateIdr,
        minNights: row.minNights,
        closedToArrival: row.closedToArrival,
        closedToDeparture: row.closedToDeparture,
        stopSell: row.stopSell,
      });
    }
    const weekdays = new Map<number, Change & { arrivalAllowed: boolean }>();
    for (const row of weekdayRows) {
      if (row.unitId !== room.id) continue;
      weekdays.set(row.weekday, {
        type: row.adjustmentType,
        value: row.adjustmentValue,
        arrivalAllowed: row.arrivalAllowed,
      });
    }
    const takenDates = new Set<string>();
    for (const row of nightRows) {
      if (row.unitId === room.id) takenDates.add(row.date);
    }
    const plans: CalendarPlan[] = planRows
      .filter((row) => row.unitId === room.id)
      .map((row) => ({
        rate: { type: row.derivationType as Change['type'], value: row.derivationValue },
        minNights: row.minNights,
        advanceDays: row.advanceDays,
        bookingFrom: row.bookingFrom,
        bookingUntil: row.bookingUntil,
        stayFrom: row.stayFrom,
        stayUntil: row.stayUntil,
      }));
    return {
      base: room.base,
      cleaningFee: room.cleaningFee,
      defaultMinNights: room.defaultMinNights,
      floor: room.floor,
      ceiling: room.ceiling,
      seasons: seasonRows.filter((row) => row.unitId === room.id),
      overrides,
      weekdays,
      takenDates,
      plans,
    };
  });

  return calendarDays({ today, dates, rounding, tax, rooms });
}
