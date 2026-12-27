// The example booking of the requirements: 2 nights in a Garden Villa from Friday 12 March 2027.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CANCEL_TEMPLATES,
  type Change,
  type NightInput,
  nightPrice,
  paymentParts,
  placeGuests,
  refundPercent,
  refundStepsFault,
  stayTotal,
  voucherDiscount,
  voucherValid,
} from './price.ts';

const NONE: Change = { type: 'none', value: 0 };
const night = (values: Partial<NightInput> = {}): NightInput => ({
  date: '2027-03-12',
  base: 1_000_000,
  datePrice: null,
  seasons: [],
  weekday: NONE,
  rate: NONE,
  step: 1000,
  rounding: 'nearest',
  floor: null,
  ceiling: null,
  ...values,
});
const percent = (value: number): Change => ({ type: 'percent', value });
const fixed = (value: number): Change => ({ type: 'fixed_idr', value });
const season = (values: object) => ({
  id: 1,
  name: 'High',
  priority: 10,
  start: '2027-03-01',
  end: '2027-03-31',
  price: 2_000_000,
  ...values,
});

test('T-56 3.8.4 to 3.8.6 the weekday rule comes first, then the rate, then the rounding', () => {
  assert.equal(nightPrice(night({ weekday: percent(10), rate: fixed(250_000) })).price, 1_350_000);
  assert.equal(nightPrice(night({ weekday: fixed(250_000), rate: percent(10) })).price, 1_375_000);
});

test('3.8.4 6.4.10 6.4.11 6.4.21 the date price wins, then the highest season, then the base price', () => {
  assert.deepEqual(nightPrice(night()), { price: 1_000_000, source: 'base', season: null });
  const both = [season({}), season({ id: 2, name: 'Peak', priority: 20, price: 3_000_000 })];
  assert.deepEqual(nightPrice(night({ seasons: both })), { price: 3_000_000, source: 'season', season: 'Peak' });
  const equal = [season({ id: 2, name: 'Later', price: 2_500_000 }), season({})];
  assert.equal(nightPrice(night({ seasons: equal })).price, 2_500_000);
  assert.equal(nightPrice(night({ seasons: both, datePrice: 900_000 })).source, 'date');
  // A season price of 0 means the base price, also below a season with a price.
  const free = [season({}), season({ id: 2, priority: 20, price: 0 })];
  assert.deepEqual(nightPrice(night({ seasons: free })), { price: 1_000_000, source: 'base', season: null });
  assert.equal(nightPrice(night({ seasons: [season({ end: '2027-03-11' })] })).source, 'base');
});

test('T-55 3.8.2 3.8.6 rounds a half up to the step, and keeps the price between floor and ceiling', () => {
  assert.equal(nightPrice(night({ base: 1_000_500 })).price, 1_001_000);
  assert.equal(nightPrice(night({ base: 1_000_499 })).price, 1_000_000);
  assert.equal(nightPrice(night({ base: 1_000_001, rounding: 'up' })).price, 1_001_000);
  assert.equal(nightPrice(night({ base: 1_000_999, rounding: 'down' })).price, 1_000_000);
  // Without rounding to a step, a half rupiah still goes up.
  assert.equal(nightPrice(night({ base: 10_001, rate: percent(-50), rounding: 'none' })).price, 5001);
  assert.equal(nightPrice(night({ floor: 1_200_000 })).price, 1_200_000);
  assert.equal(nightPrice(night({ ceiling: 800_000 })).price, 800_000);
  assert.equal(nightPrice(night({ rate: fixed(-5_000_000) })).price, 0);
});

const room = { included: 2, most: 3 };

test('T-58 3.8.10 3.8.11 places 1 adult in each room, then the others with the oldest child first', () => {
  const placed = placeGuests([room, room], 3, [3, 8, 12], 4);
  assert.deepEqual(placed, {
    rooms: [
      { guests: 3, extra: 1 },
      { guests: 2, extra: 0 },
    ],
  });
});

test('T-59 3.8.12 3.8.13 names too few adults and too many guests', () => {
  assert.deepEqual(placeGuests([room], 3, [12, 8], 4), { fault: 'TOO_MANY_GUESTS' });
  assert.deepEqual(placeGuests([room, room], 1, [], 4), { fault: 'TOO_FEW_ADULTS' });
});

test('T-60 3.8.15 to 3.8.19 the example booking costs 3,363,800', () => {
  const nights = [1_100_000, 1_100_000];
  const cart = {
    rooms: [{ nightPrices: nights, extraGuests: 1, extraGuestFee: 150_000, cleaningFee: 200_000 }],
    voucher: { type: 'percent' as const, value: 10 },
    extras: [{ price: 350_000, quantity: 1, mode: 'per_stay' as const }],
    guests: 3,
    tax: { serviceCharge: 1000, tax: 1000, mode: 'added' as const, taxOnService: true },
  };
  assert.deepEqual(stayTotal(cart), {
    rooms: 2_700_000,
    discount: 270_000,
    extras: 350_000,
    serviceCharge: 278_000,
    tax: 305_800,
    total: 3_363_800,
  });
  assert.equal(stayTotal({ ...cart, extras: [] }).total, 2_940_300);
  assert.equal(stayTotal({ ...cart, extras: [], voucher: null }).total, 3_267_000);
  const each = (mode: 'per_night' | 'per_guest') =>
    stayTotal({ ...cart, extras: [{ price: 100_000, quantity: 2, mode }] }).extras;
  assert.equal(each('per_night'), 400_000);
  assert.equal(each('per_guest'), 600_000);
});

test('3.8.16 a voucher takes at most 80 percent, or not more than the subtotal', () => {
  assert.equal(voucherDiscount(1_000_005, { type: 'percent', value: 10 }), 100_001);
  assert.equal(voucherDiscount(1_000_000, { type: 'percent', value: 90 }), 800_000);
  assert.equal(voucherDiscount(1_000_000, { type: 'fixed_idr', value: 5_000_000 }), 1_000_000);
});

test('T-61 3.8.18 6.7.8 a voucher outside one of its limits is not valid', () => {
  const voucher = {
    active: true,
    uses: 4,
    maxUses: 5,
    rooms: [7],
    validFrom: '2027-02-01',
    validUntil: '2027-02-01',
    stayFrom: '2027-03-01',
    stayUntil: '2027-03-31',
    minNights: 2,
  };
  const cart = { today: '2027-02-01', arrival: '2027-03-12', departure: '2027-03-14', rooms: [7] };
  assert.equal(voucherValid(voucher, cart), true);
  for (const [name, wrong] of Object.entries({
    stopped: { active: false },
    'no uses left': { uses: 5 },
    'a different room': { rooms: [8] },
    'booked too early': { validFrom: '2027-02-02' },
    'booked too late': { validUntil: '2027-01-31' },
    'a night before the stay dates': { stayFrom: '2027-03-13' },
    'a night after the stay dates': { stayUntil: '2027-03-12' },
    'too short': { minNights: 3 },
  })) {
    assert.equal(voucherValid({ ...voucher, ...wrong }, cart), false, name);
  }
  // The last night is the day before departure.
  assert.equal(voucherValid({ ...voucher, stayUntil: '2027-03-13' }, cart), true);
  assert.equal(voucherValid({ ...voucher, maxUses: null, rooms: [] }, cart), true);
});

test('T-62 3.8.20 asks for all of it when the balance date is today, and for a deposit before that', () => {
  const rule = { total: 3_363_800, depositPercent: 30, balanceDueDays: 14, payFull: false, today: '2027-02-01' };
  assert.deepEqual(paymentParts({ ...rule, arrival: '2027-02-11' }), [
    { kind: 'full', amount: 3_363_800, due: '2027-02-01' },
  ]);
  assert.deepEqual(paymentParts({ ...rule, arrival: '2027-03-12' }), [
    { kind: 'deposit', amount: 1_009_140, due: '2027-02-01' },
    { kind: 'balance', amount: 2_354_660, due: '2027-02-26' },
  ]);
  assert.equal(paymentParts({ ...rule, arrival: '2027-02-15' })[0]?.kind, 'full');
  assert.deepEqual(paymentParts({ ...rule, arrival: '2027-03-12', depositPercent: 0 }), [
    { kind: 'at_hotel', amount: 3_363_800, due: '2027-03-12' },
  ]);
  assert.equal(paymentParts({ ...rule, arrival: '2027-03-12', depositPercent: 0, payFull: true })[0]?.kind, 'full');
  assert.equal(paymentParts({ ...rule, arrival: '2027-03-12', depositPercent: 100 })[0]?.kind, 'full');
});

test('T-63 3.8.21 3.8.22 takes the refund percent from the saved steps', () => {
  const steps = [
    { days_before: 7, refund_percent: 50 },
    { days_before: 14, refund_percent: 100 },
  ];
  const on = (date: string) => refundPercent(steps, date, '2027-03-12');
  assert.equal(on('2027-02-26'), 100);
  assert.equal(on('2027-02-27'), 50);
  assert.equal(on('2027-03-05'), 50);
  assert.equal(on('2027-03-06'), 0);
  assert.equal(refundPercent([], '2027-02-01', '2027-03-12'), 0);
});

test('T-140 6.6.5 6.6.6 6.6.8 refuses 2 steps for 1 day and a percent that rises', () => {
  const step = (days_before: number, refund_percent: number) => ({ days_before, refund_percent });
  assert.equal(refundStepsFault([step(7, 50), step(7, 40)]), 'duplicate');
  assert.equal(refundStepsFault([step(3, 80), step(14, 100), step(7, 50)]), 'rises');
  assert.equal(refundStepsFault([step(3, 50), step(14, 100), step(7, 50)]), null);
  for (const template of Object.values(CANCEL_TEMPLATES)) assert.equal(refundStepsFault(template.windows), null);
});
