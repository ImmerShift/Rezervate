// The 13 tests that decide if the system offers a room and rate, in the order of Figure 9 (3.8.7, 3.8.8).
import { addDays, nightCount } from './dates.ts';

const MOST_DAYS_AHEAD = 540;
const MOST_NIGHTS = 90;

interface Day {
  stopSell: boolean;
  closedToArrival: boolean;
  closedToDeparture: boolean;
}

export interface SaleInput {
  today: string;
  arrival: string;
  departure: string;
  /** The hotel, the room type and the room are active and sold online. */
  soldOnline: boolean;
  plan: {
    /** The rate plan is active, public and for this room. */
    offered: boolean;
    minNights: number;
    maxNights: number | null;
    advanceDays: number | null;
    bookingFrom?: string | null;
    bookingUntil?: string | null;
    stayFrom?: string | null;
    stayUntil?: string | null;
  };
  /** The limits of each night of the stay, the arrival night first. */
  nights: readonly Day[];
  departureDay: Day;
  weekdayArrivalAllowed: boolean;
  /** The smallest stay that the arrival date permits. */
  arrivalMinNights: number;
  roomFree: boolean;
}

/** The reason code of the first failed test, or null when the room and rate can be offered. */
export function saleFault(sale: SaleInput): string | null {
  const { today, arrival, departure, plan } = sale;
  const ahead = nightCount(today, arrival);
  const nights = nightCount(arrival, departure);
  const lastNight = addDays(departure, -1);
  const tests: [string, () => boolean][] = [
    ['DATE_OUT_OF_RANGE', () => ahead >= 0 && ahead <= MOST_DAYS_AHEAD],
    ['STAY_TOO_LONG', () => nights >= 1 && nights <= MOST_NIGHTS],
    ['NOT_SOLD_ONLINE', () => sale.soldOnline],
    ['PLAN_NOT_AVAILABLE', () => plan.offered],
    ['PLAN_NOT_AVAILABLE', () => (plan.bookingFrom ?? today) <= today && today <= (plan.bookingUntil ?? today)],
    ['PLAN_NOT_AVAILABLE', () => (plan.stayFrom ?? arrival) <= arrival && lastNight <= (plan.stayUntil ?? lastNight)],
    ['BOOK_EARLIER', () => ahead >= (plan.advanceDays ?? 0)],
    ['CLOSED_DATES', () => !sale.nights.some((night) => night.stopSell)],
    ['NO_ARRIVAL', () => !sale.nights[0]?.closedToArrival && sale.weekdayArrivalAllowed],
    ['NO_DEPARTURE', () => !sale.departureDay.closedToDeparture],
    ['MIN_NIGHTS', () => nights >= Math.max(plan.minNights, sale.arrivalMinNights)],
    ['MAX_NIGHTS', () => nights <= (plan.maxNights ?? nights)],
    ['NO_ROOMS', () => sale.roomFree],
  ];
  return tests.find(([, passes]) => !passes())?.[0] ?? null;
}
