import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOOKING_MAX_DAYS_AHEAD,
  BOOKING_MAX_NIGHTS,
  type CalendarRoom,
  calendarDays,
  calendarRange,
  canSelectDeparture,
  isIsoDate,
  mergeDateOverride,
  searchDateFault,
} from './calendar.ts';
import { addDays } from './dates.ts';
import { stayTotal } from './price.ts';
import type { TaxRules } from './tax.ts';

const TAX: TaxRules = { serviceCharge: 1000, tax: 1000, mode: 'added', taxOnService: true };
const ROUNDING = { step: 1000, rounding: 'nearest' as const };
const TODAY = '2027-02-01';

const baseRoom = (overrides: Partial<CalendarRoom> = {}): CalendarRoom => ({
  base: 1_000_000,
  cleaningFee: 0,
  defaultMinNights: 1,
  floor: null,
  ceiling: null,
  seasons: [],
  overrides: new Map(),
  weekdays: new Map(),
  takenDates: new Set(),
  plans: [
    {
      rate: { type: 'none', value: 0 },
      minNights: 1,
      maxNights: null,
      advanceDays: null,
      bookingFrom: null,
      bookingUntil: null,
      stayFrom: null,
      stayUntil: null,
    },
  ],
  ...overrides,
});

test('calendarRange spans 1 to 3 calendar months without overflowing short months', () => {
  const two = calendarRange('2027-03-01', 2);
  assert.equal(two[0], '2027-03-01');
  assert.equal(two.at(-1), '2027-04-30');
  assert.equal(two.length, 61);

  const feb = calendarRange('2028-02-01', 1);
  assert.equal(feb.at(-1), '2028-02-29');
  assert.equal(feb.length, 29);

  const clamp = calendarRange('2027-01-31', 1);
  assert.equal(clamp.at(-1), '2027-02-27');
});

test('3.1.8 T-05 accepts arrivals up to 540 days ahead and stays of 1 to 90 nights', () => {
  assert.equal(searchDateFault(TODAY, TODAY, addDays(TODAY, 1)), null);
  assert.equal(searchDateFault(TODAY, addDays(TODAY, BOOKING_MAX_DAYS_AHEAD), addDays(TODAY, 541)), null);
  assert.equal(searchDateFault(TODAY, TODAY, addDays(TODAY, BOOKING_MAX_NIGHTS)), null);

  assert.equal(searchDateFault(TODAY, '2027-01-31', '2027-02-02'), 'DATE_OUT_OF_RANGE');
  assert.equal(searchDateFault(TODAY, addDays(TODAY, 541), addDays(TODAY, 542)), 'DATE_OUT_OF_RANGE');
  assert.equal(searchDateFault(TODAY, '2027-03-10', '2027-03-10'), 'VALIDATION_FAILED');
  assert.equal(searchDateFault(TODAY, '2027-03-10', '2027-03-09'), 'VALIDATION_FAILED');
  assert.equal(searchDateFault(TODAY, TODAY, addDays(TODAY, 91)), 'STAY_TOO_LONG');
  // Impossible calendar dates must be rejected instead of producing NaN or rolling over.
  assert.equal(isIsoDate('2027-02-31'), false);
  assert.equal(isIsoDate('2027-99-99'), false);
  assert.equal(searchDateFault(TODAY, '2027-99-99', '2027-03-02'), 'VALIDATION_FAILED');
  assert.equal(searchDateFault(TODAY, '2027-02-31', '2027-03-02'), 'VALIDATION_FAILED');
});

test('3.1.5 3.1.6 3.1.13 3.1.14 T-03 T-04 T-67 computes closed dates, min stay and lowest price from 3.8 rules', () => {
  // Saturday 2027-03-13 has a +20% weekend rule; 2027-03-12 has min stay 2; 2027-03-14 is sold out.
  const room = baseRoom({
    weekdays: new Map([[6, { type: 'percent', value: 20, arrivalAllowed: true }]]),
    overrides: new Map([
      [
        '2027-03-12',
        { nightlyRateIdr: null, minNights: 2, closedToArrival: false, closedToDeparture: false, stopSell: false },
      ],
    ]),
    takenDates: new Set(['2027-03-14']),
  });
  const days = calendarDays({
    today: TODAY,
    dates: ['2027-03-12', '2027-03-13', '2027-03-14'],
    rounding: ROUNDING,
    tax: TAX,
    rooms: [room],
  });

  // 1 night at Rp 1,000,000 with 10% service + 10% compounding tax = Rp 1,210,000 (matches stayTotal).
  const oneNight = stayTotal({
    rooms: [{ nightPrices: [1_000_000], extraGuests: 0, extraGuestFee: 0, cleaningFee: 0 }],
    voucher: null,
    extras: [],
    guests: 2,
    tax: TAX,
  }).total;
  assert.equal(oneNight, 1_210_000);

  assert.deepEqual(days[0], {
    date: '2027-03-12',
    can_arrive: true,
    can_depart: true,
    min_nights: 2,
    sold_out: false,
    lowest_price_idr: 1_210_000,
  });
  // Saturday +20% = 1,200,000 -> with 10% + 10% = 1,452,000.
  assert.deepEqual(days[1], {
    date: '2027-03-13',
    can_arrive: true,
    can_depart: true,
    min_nights: 1,
    sold_out: false,
    lowest_price_idr: 1_452_000,
  });
  // Sold out on 14 March: cannot stay or arrive, but a guest from 13 March can still depart on 14 March.
  assert.deepEqual(days[2], {
    date: '2027-03-14',
    can_arrive: false,
    can_depart: true,
    min_nights: null,
    sold_out: true,
    lowest_price_idr: null,
  });
});

test('decision 0011 refuses a rate plan whose discount drops a night below Rp 10,000', () => {
  const room = baseRoom({
    plans: [
      {
        rate: { type: 'fixed_idr', value: -995_000 },
        minNights: 1,
        maxNights: null,
        advanceDays: null,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
      },
      {
        rate: { type: 'percent', value: -10 },
        minNights: 1,
        maxNights: null,
        advanceDays: null,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
      },
    ],
  });
  const [day] = calendarDays({
    today: TODAY,
    dates: ['2027-03-12'],
    rounding: ROUNDING,
    tax: { serviceCharge: 0, tax: 0, mode: 'added', taxOnService: false },
    rooms: [room],
  });
  // The -995,000 plan gives Rp 5,000 (< Rp 10,000) and is skipped; the -10% plan wins at Rp 900,000.
  assert.equal(day?.lowest_price_idr, 900_000);
  assert.equal(day?.sold_out, false);
});

test('respects past dates, 540-day limit, advance purchase, CTA, CTD and multi-room min nights', () => {
  const roomA = baseRoom({
    overrides: new Map([
      [
        '2027-02-05',
        { nightlyRateIdr: null, minNights: null, closedToArrival: true, closedToDeparture: true, stopSell: false },
      ],
    ]),
    plans: [
      {
        rate: { type: 'none', value: 0 },
        minNights: 3,
        maxNights: null,
        advanceDays: 5,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
      },
    ],
  });
  const roomB = baseRoom({
    base: 1_500_000,
    plans: [
      {
        rate: { type: 'none', value: 0 },
        minNights: 2,
        maxNights: null,
        advanceDays: 0,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
      },
    ],
  });
  const far = addDays(TODAY, 541);
  const days = calendarDays({
    today: TODAY,
    dates: ['2027-01-31', '2027-02-05', '2027-02-10', far],
    rounding: ROUNDING,
    tax: { serviceCharge: 0, tax: 0, mode: 'added', taxOnService: false },
    rooms: [roomA, roomB],
  });
  // Past date
  assert.deepEqual(days[0], {
    date: '2027-01-31',
    can_arrive: false,
    can_depart: false,
    min_nights: null,
    sold_out: true,
    lowest_price_idr: null,
  });
  // 2027-02-05 is 4 days ahead: roomA fails advanceDays=5 and CTA/CTD, roomB is available at 1,500,000 with min 2
  assert.equal(days[1]?.can_arrive, true);
  assert.equal(days[1]?.can_depart, true);
  assert.equal(days[1]?.min_nights, 2);
  assert.equal(days[1]?.lowest_price_idr, 1_500_000);
  // 2027-02-10: both rooms open; lowest price from roomA (1,000,000), lowest min_nights from roomB (2)
  assert.equal(days[2]?.lowest_price_idr, 1_000_000);
  assert.equal(days[2]?.min_nights, 2);
  // 541 days ahead: cannot arrive or stay, but can depart from a stay that started on day 540
  assert.equal(days[3]?.sold_out, true);
  assert.equal(days[3]?.can_arrive, false);
  assert.equal(days[3]?.can_depart, true);
  assert.equal(days[3]?.lowest_price_idr, null);
});

test('3.1.5 3.1.6 3.1.7 3.1.15 T-68 controls which departure dates are selectable', () => {
  const map = new Map([
    [
      '2027-03-10',
      { date: '2027-03-10', can_arrive: true, can_depart: true, min_nights: 2, sold_out: false, lowest_price_idr: 1e6 },
    ],
    [
      '2027-03-11',
      { date: '2027-03-11', can_arrive: true, can_depart: true, min_nights: 1, sold_out: false, lowest_price_idr: 1e6 },
    ],
    [
      '2027-03-12',
      {
        date: '2027-03-12',
        can_arrive: false,
        can_depart: true,
        min_nights: null,
        sold_out: true,
        lowest_price_idr: null,
      },
    ],
    [
      '2027-03-13',
      { date: '2027-03-13', can_arrive: true, can_depart: true, min_nights: 1, sold_out: false, lowest_price_idr: 1e6 },
    ],
  ]);
  // 1 night blocked by min_nights=2
  assert.equal(canSelectDeparture(map, '2027-03-10', '2027-03-11', false), false);
  // 2 nights checking out on sold-out 12 March is allowed (stay nights are 10 and 11)
  assert.equal(canSelectDeparture(map, '2027-03-10', '2027-03-12', false), true);
  // 3 nights crosses sold-out night 12 March -> refused
  assert.equal(canSelectDeparture(map, '2027-03-10', '2027-03-13', false), false);
  // Over 90 nights -> refused even in degraded mode
  assert.equal(canSelectDeparture(map, '2027-03-10', addDays('2027-03-10', 91), true), false);
  // Unloaded intermediate night cannot be crossed when not degraded
  const withGap = new Map(map);
  withGap.delete('2027-03-11');
  assert.equal(canSelectDeparture(withGap, '2027-03-10', '2027-03-12', false), false);
  // Degraded mode (price request failed, 3.1.15 / T-68) lets the guest pick any 1..90 night stay
  assert.equal(canSelectDeparture(new Map(), '2027-03-10', '2027-03-11', true), true);
});

test('does not allow arrival when date minimum stay exceeds the rate plan maximum stay', () => {
  const room = baseRoom({
    overrides: new Map([
      [
        '2027-03-12',
        { nightlyRateIdr: null, minNights: 3, closedToArrival: false, closedToDeparture: false, stopSell: false },
      ],
    ]),
    plans: [
      {
        rate: { type: 'none', value: 0 },
        minNights: 1,
        maxNights: 2,
        advanceDays: null,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
      },
    ],
  });
  const [day] = calendarDays({
    today: TODAY,
    dates: ['2027-03-12'],
    rounding: ROUNDING,
    tax: { serviceCharge: 0, tax: 0, mode: 'added', taxOnService: false },
    rooms: [room],
  });
  assert.equal(day?.can_arrive, false);
  assert.equal(day?.min_nights, null);
});

test('IMP-2.1 IMP-2.2 merges rate-plan overrides without bypassing room stop-sell and enforces stay-through minimums', () => {
  const unitOv = {
    nightlyRateIdr: 1_200_000,
    minNights: 2,
    minStayThrough: 3,
    maxNights: 7,
    closedToArrival: false,
    closedToDeparture: false,
    stopSell: false,
  };
  const planOv = {
    nightlyRateIdr: 1_500_000,
    minNights: null,
    minStayThrough: 4,
    maxNights: 5,
    closedToArrival: true,
    closedToDeparture: false,
    stopSell: false,
  };
  assert.deepEqual(mergeDateOverride(unitOv, planOv), {
    nightlyRateIdr: 1_500_000,
    minNights: 2,
    minStayThrough: 4,
    maxNights: 5,
    closedToArrival: true,
    closedToDeparture: false,
    stopSell: false,
  });
  // Plan override cannot clear a room-wide stop-sell.
  assert.equal(mergeDateOverride({ ...unitOv, stopSell: true }, planOv)?.stopSell, true);

  // One plan stopped on a date leaves the other plan open on the calendar.
  const room = baseRoom({
    plans: [
      {
        rate: { type: 'none', value: 0 },
        minNights: 1,
        maxNights: null,
        advanceDays: null,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
        planOverrides: new Map([
          [
            '2027-03-12',
            { nightlyRateIdr: null, minNights: null, closedToArrival: false, closedToDeparture: false, stopSell: true },
          ],
        ]),
      },
      {
        rate: { type: 'fixed_idr', value: 200_000 },
        minNights: 1,
        maxNights: null,
        advanceDays: null,
        bookingFrom: null,
        bookingUntil: null,
        stayFrom: null,
        stayUntil: null,
        planOverrides: new Map([
          [
            '2027-03-12',
            {
              nightlyRateIdr: null,
              minNights: null,
              minStayThrough: 4,
              closedToArrival: false,
              closedToDeparture: false,
              stopSell: false,
            },
          ],
        ]),
      },
    ],
  });
  const [day] = calendarDays({
    today: TODAY,
    dates: ['2027-03-12'],
    rounding: ROUNDING,
    tax: { serviceCharge: 0, tax: 0, mode: 'added', taxOnService: false },
    rooms: [room],
  });
  assert.equal(day?.sold_out, false);
  assert.equal(day?.lowest_price_idr, 1_200_000);
  assert.equal(day?.min_nights, 4);
});
