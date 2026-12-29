import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type SaleInput, saleFault } from './sale.ts';

const open = { stopSell: false, closedToArrival: false, closedToDeparture: false };
const sale = (values: Partial<SaleInput> = {}): SaleInput => ({
  today: '2027-02-01',
  arrival: '2027-03-12',
  departure: '2027-03-14',
  soldOnline: true,
  plan: { offered: true, minNights: 1, maxNights: null, advanceDays: null },
  nights: [open, open],
  departureDay: open,
  weekdayArrivalAllowed: true,
  arrivalMinNights: 1,
  roomFree: true,
  ...values,
});
const plan = (values: object) => ({ plan: { ...sale().plan, ...values } });

test('3.8.7 offers a room and rate that pass each of the 13 tests', () => {
  assert.equal(saleFault(sale()), null);
});

test('3.8.7 3.8.9 each test gives its own reason', () => {
  const cases: [string, Partial<SaleInput>][] = [
    ['DATE_OUT_OF_RANGE', { arrival: '2027-01-31', departure: '2027-02-02' }],
    ['DATE_OUT_OF_RANGE', { today: '2025-09-01' }],
    ['STAY_TOO_LONG', { departure: '2027-06-11' }],
    ['STAY_TOO_LONG', { departure: '2027-03-12' }],
    ['NOT_SOLD_ONLINE', { soldOnline: false }],
    ['PLAN_NOT_AVAILABLE', plan({ offered: false })],
    ['PLAN_NOT_AVAILABLE', plan({ bookingFrom: '2027-02-02' })],
    ['PLAN_NOT_AVAILABLE', plan({ bookingUntil: '2027-01-31' })],
    ['PLAN_NOT_AVAILABLE', plan({ stayFrom: '2027-03-13' })],
    ['PLAN_NOT_AVAILABLE', plan({ stayUntil: '2027-03-12' })],
    ['BOOK_EARLIER', plan({ advanceDays: 40 })],
    ['CLOSED_DATES', { nights: [open, { ...open, stopSell: true }] }],
    ['NO_ARRIVAL', { nights: [{ ...open, closedToArrival: true }, open] }],
    ['NO_ARRIVAL', { weekdayArrivalAllowed: false }],
    ['NO_DEPARTURE', { departureDay: { ...open, closedToDeparture: true } }],
    ['MIN_NIGHTS', { arrivalMinNights: 3 }],
    ['MIN_NIGHTS', plan({ minNights: 3 })],
    ['MAX_NIGHTS', plan({ maxNights: 1 })],
    ['NO_ROOMS', { roomFree: false }],
  ];
  for (const [code, values] of cases) assert.equal(saleFault(sale(values)), code, JSON.stringify(values));
});

test('T-57 3.8.8 the first failed test gives the reason', () => {
  const both = sale({ nights: [{ ...open, closedToArrival: true }, open], arrivalMinNights: 3 });
  assert.equal(saleFault(both), 'NO_ARRIVAL');
});

test('IMP-2.2 enforces minStayThrough and maxNights across any touched night of the stay', () => {
  // Dec 31 has 4-night stay-through minimum: a 2-night stay arriving on Dec 30 must fail MIN_NIGHTS.
  const stayThrough = sale({ nights: [open, { ...open, minStayThrough: 4 }] });
  assert.equal(saleFault(stayThrough), 'MIN_NIGHTS');

  // A 4-night stay touching the same night passes.
  const longEnough = sale({
    arrival: '2027-12-30',
    departure: '2028-01-03',
    nights: [open, { ...open, minStayThrough: 4 }, open, open],
  });
  assert.equal(saleFault(longEnough), null);

  // Per-night maxNights caps stay length even when plan.maxNights is null.
  const overMax = sale({
    arrival: '2027-03-12',
    departure: '2027-03-16',
    nights: [open, { ...open, maxNights: 3 }, open, open],
  });
  assert.equal(saleFault(overMax), 'MAX_NIGHTS');
});
