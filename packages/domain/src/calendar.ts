// Date selector availability, minimum stays and lowest nightly prices (3.1.5 to 3.1.15, 3.8).
import { nightCount, nightsBetween, weekdayOf } from './dates.ts';
import { type Change, coveringSeason, type NightInput, nightPrice, type SeasonPrice } from './price.ts';
import { type TaxRules, withTax } from './tax.ts';

export const BOOKING_MAX_DAYS_AHEAD = 540;
export const BOOKING_MAX_NIGHTS = 90;
export const BOOKING_MAX_ROOMS = 9;
/** Decision 0011: a rate plan discount must not drop a night below Rp 10,000. */
export const MIN_NIGHT_PRICE_IDR = 10_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar YYYY-MM-DD date (rejects values like 2027-02-31 or 2027-99-99). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export interface CalendarPlan {
  rate: Change;
  minNights: number;
  maxNights: number | null;
  advanceDays: number | null;
  bookingFrom: string | null;
  bookingUntil: string | null;
  stayFrom: string | null;
  stayUntil: string | null;
  /** Optional rate-plan-specific overrides keyed by YYYY-MM-DD (IMP-2.1). */
  planOverrides?: ReadonlyMap<string, CalendarOverride>;
}

export interface CalendarOverride {
  nightlyRateIdr: number | null;
  minNights: number | null;
  minStayThrough?: number | null;
  maxNights?: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
}

/**
 * Merges a unit-level date override with an optional rate-plan-specific override (IMP-2.1).
 * A rate-plan override can tighten restrictions or replace price, never bypass a room-wide stop-sell.
 */
export function mergeDateOverride(
  unitOverride: CalendarOverride | undefined,
  planOverride: CalendarOverride | undefined,
): CalendarOverride | undefined {
  if (!planOverride) return unitOverride;
  if (!unitOverride) return planOverride;
  const minStayThrough =
    unitOverride.minStayThrough != null && planOverride.minStayThrough != null
      ? Math.max(unitOverride.minStayThrough, planOverride.minStayThrough)
      : (planOverride.minStayThrough ?? unitOverride.minStayThrough ?? null);
  const maxNights =
    unitOverride.maxNights != null && planOverride.maxNights != null
      ? Math.min(unitOverride.maxNights, planOverride.maxNights)
      : (planOverride.maxNights ?? unitOverride.maxNights ?? null);
  return {
    nightlyRateIdr: planOverride.nightlyRateIdr ?? unitOverride.nightlyRateIdr,
    minNights: planOverride.minNights ?? unitOverride.minNights,
    minStayThrough,
    maxNights,
    closedToArrival: unitOverride.closedToArrival || planOverride.closedToArrival,
    closedToDeparture: unitOverride.closedToDeparture || planOverride.closedToDeparture,
    stopSell: unitOverride.stopSell || planOverride.stopSell,
  };
}

export interface CalendarRoom {
  base: number;
  cleaningFee: number;
  defaultMinNights: number;
  floor: number | null;
  ceiling: number | null;
  seasons: readonly (SeasonPrice & { minNights: number | null })[];
  /** Keyed by YYYY-MM-DD. */
  overrides: ReadonlyMap<string, CalendarOverride>;
  /** Keyed by weekday 1..7 (Monday..Sunday). */
  weekdays: ReadonlyMap<number, Change & { arrivalAllowed: boolean }>;
  /** Dates YYYY-MM-DD where this room already has a unit_nights row. */
  takenDates: ReadonlySet<string>;
  /** Active public rate plans linked to this room. */
  plans: readonly CalendarPlan[];
}

export interface CalendarDay {
  date: string;
  can_arrive: boolean;
  can_depart: boolean;
  min_nights: number | null;
  sold_out: boolean;
  lowest_price_idr: number | null;
}

const NO_CHANGE: Change = { type: 'none', value: 0 };

/** Dates from `from` through the same day `months` calendar months later (clamped to month end). */
export function calendarRange(from: string, months: number): string[] {
  if (!isIsoDate(from) || !Number.isInteger(months) || months < 1) return [];
  const [year = 0, month = 1, day = 1] = from.split('-').map(Number);
  const total = year * 12 + (month - 1) + months;
  const endYear = Math.floor(total / 12);
  const endMonth = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
  const end = `${String(endYear).padStart(4, '0')}-${String(endMonth).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  return nightsBetween(from, end);
}

/** Validates arrival and departure against hotel today, 540-day window and 90-night stay limit (3.1.8). */
export function searchDateFault(
  today: string,
  checkIn: string,
  checkOut: string,
): 'DATE_OUT_OF_RANGE' | 'STAY_TOO_LONG' | 'VALIDATION_FAILED' | null {
  if (!isIsoDate(today) || !isIsoDate(checkIn) || !isIsoDate(checkOut)) return 'VALIDATION_FAILED';
  const ahead = nightCount(today, checkIn);
  if (!Number.isFinite(ahead) || ahead < 0 || ahead > BOOKING_MAX_DAYS_AHEAD) return 'DATE_OUT_OF_RANGE';
  const nights = nightCount(checkIn, checkOut);
  if (!Number.isFinite(nights) || nights < 1) return 'VALIDATION_FAILED';
  if (nights > BOOKING_MAX_NIGHTS) return 'STAY_TOO_LONG';
  return null;
}

/** Computes calendar availability, min stay and lowest 1-night price using section 3.8 rules. */
export function calendarDays({
  today,
  dates,
  rounding,
  tax,
  rooms,
}: {
  today: string;
  dates: readonly string[];
  rounding: Pick<NightInput, 'step' | 'rounding'>;
  tax: TaxRules;
  rooms: readonly CalendarRoom[];
}): CalendarDay[] {
  return dates.map((date) => {
    const ahead = nightCount(today, date);
    const inStay = ahead >= 0 && ahead <= BOOKING_MAX_DAYS_AHEAD;
    const inDepart = ahead >= 1 && ahead <= BOOKING_MAX_DAYS_AHEAD + BOOKING_MAX_NIGHTS;
    let canArrive = false;
    let canDepart = false;
    let minNights: number | null = null;
    let lowest: number | null = null;
    let free = false;

    for (const room of rooms) {
      if (!room.plans.length) continue;
      const own = room.overrides.get(date);
      if (inDepart && !own?.closedToDeparture) canDepart = true;
      if (!inStay || room.takenDates.has(date) || own?.stopSell) continue;

      const weekday = room.weekdays.get(weekdayOf(date));
      const season = coveringSeason(room.seasons, date);
      const weekdayChange: Change = weekday ? { type: weekday.type, value: weekday.value } : NO_CHANGE;

      for (const plan of room.plans) {
        const effective = mergeDateOverride(own, plan.planOverrides?.get(date));
        if (effective?.stopSell) continue;
        if (plan.maxNights !== null && plan.maxNights < plan.minNights) continue;
        if ((plan.bookingFrom ?? today) > today || today > (plan.bookingUntil ?? today)) continue;
        if ((plan.stayFrom ?? date) > date || date > (plan.stayUntil ?? date)) continue;
        // Any stay covering `date` arrives on or before `date`, so advanceDays cannot pass if ahead < advanceDays.
        if (ahead < (plan.advanceDays ?? 0)) continue;
        const night = nightPrice({
          ...rounding,
          date,
          base: room.base,
          datePrice: effective?.nightlyRateIdr ?? null,
          seasons: room.seasons,
          weekday: weekdayChange,
          rate: plan.rate,
          floor: room.floor,
          ceiling: room.ceiling,
        }).price;
        if (night < MIN_NIGHT_PRICE_IDR) continue;
        const total = withTax(night + room.cleaningFee, tax).total;
        free = true;
        lowest = lowest === null ? total : Math.min(lowest, total);
        const dateMin = effective?.minNights ?? season?.minNights ?? room.defaultMinNights;
        const need = Math.max(plan.minNights, dateMin, effective?.minStayThrough ?? 1);
        const cap =
          plan.maxNights !== null && effective?.maxNights != null
            ? Math.min(plan.maxNights, effective.maxNights)
            : (effective?.maxNights ?? plan.maxNights);
        const planCanArrive = !effective?.closedToArrival && (weekday?.arrivalAllowed ?? true);
        if (planCanArrive && (cap === null || need <= cap)) {
          canArrive = true;
          minNights = minNights === null ? need : Math.min(minNights, need);
        }
      }
    }

    return {
      date,
      can_arrive: canArrive,
      can_depart: canDepart,
      min_nights: canArrive ? minNights : null,
      sold_out: !free,
      lowest_price_idr: free ? lowest : null,
    };
  });
}

/** True when `candidate` is a valid departure date after `arrival` in the date selector (3.1.5 to 3.1.15). */
export function canSelectDeparture(
  daysByDate: ReadonlyMap<string, CalendarDay>,
  arrival: string,
  candidate: string,
  degraded: boolean,
): boolean {
  if (!isIsoDate(arrival) || !isIsoDate(candidate)) return false;
  const nights = nightCount(arrival, candidate);
  if (!Number.isFinite(nights) || nights < 1 || nights > BOOKING_MAX_NIGHTS) return false;
  if (degraded) return true;
  const arrivalDay = daysByDate.get(arrival);
  const departureDay = daysByDate.get(candidate);
  if (!arrivalDay || !departureDay) return false;
  if (nights < (arrivalDay.min_nights ?? 1)) return false;
  if (!departureDay.can_depart) return false;
  for (const night of nightsBetween(arrival, candidate)) {
    const info = daysByDate.get(night);
    // Unloaded intermediate nights must not be treated as open.
    if (!info || info.sold_out) return false;
  }
  return true;
}
