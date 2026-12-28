// Date selector availability, minimum stays and lowest nightly prices (3.1.5 to 3.1.15, 3.8).
import { nightCount, nightsBetween, weekdayOf } from './dates.ts';
import { type Change, coveringSeason, type NightInput, nightPrice, type SeasonPrice } from './price.ts';
import { type TaxRules, withTax } from './tax.ts';

export const BOOKING_MAX_DAYS_AHEAD = 540;
export const BOOKING_MAX_NIGHTS = 90;
export const BOOKING_MAX_ROOMS = 9;
/** Decision 0011: a rate plan discount must not drop a night below Rp 10,000. */
export const MIN_NIGHT_PRICE_IDR = 10_000;

export interface CalendarPlan {
  rate: Change;
  minNights: number;
  advanceDays: number | null;
  bookingFrom: string | null;
  bookingUntil: string | null;
  stayFrom: string | null;
  stayUntil: string | null;
}

export interface CalendarOverride {
  nightlyRateIdr: number | null;
  minNights: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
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
  const ahead = nightCount(today, checkIn);
  if (ahead < 0 || ahead > BOOKING_MAX_DAYS_AHEAD) return 'DATE_OUT_OF_RANGE';
  const nights = nightCount(checkIn, checkOut);
  if (nights < 1) return 'VALIDATION_FAILED';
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
      const dateMin = own?.minNights ?? season?.minNights ?? room.defaultMinNights;
      const roomCanArrive = !own?.closedToArrival && (weekday?.arrivalAllowed ?? true);
      const weekdayChange: Change = weekday ? { type: weekday.type, value: weekday.value } : NO_CHANGE;

      for (const plan of room.plans) {
        if ((plan.bookingFrom ?? today) > today || today > (plan.bookingUntil ?? today)) continue;
        if ((plan.stayFrom ?? date) > date || date > (plan.stayUntil ?? date)) continue;
        // Any stay covering `date` arrives on or before `date`, so advanceDays cannot pass if ahead < advanceDays.
        if (ahead < (plan.advanceDays ?? 0)) continue;
        const night = nightPrice({
          ...rounding,
          date,
          base: room.base,
          datePrice: own?.nightlyRateIdr ?? null,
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
        if (roomCanArrive) {
          canArrive = true;
          const need = Math.max(plan.minNights, dateMin);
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
  const nights = nightCount(arrival, candidate);
  if (nights < 1 || nights > BOOKING_MAX_NIGHTS) return false;
  if (degraded) return true;
  const arrivalDay = daysByDate.get(arrival);
  if (arrivalDay && nights < (arrivalDay.min_nights ?? 1)) return false;
  const departureDay = daysByDate.get(candidate);
  if (departureDay && !departureDay.can_depart) return false;
  for (const night of nightsBetween(arrival, candidate)) {
    const info = daysByDate.get(night);
    if (info?.sold_out) return false;
  }
  return true;
}
