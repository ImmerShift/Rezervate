import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  evaluateSearch,
  freeCancelUntil,
  payNowIdr,
  perNightIdr,
  type SearchOfferInput,
  type SearchPlanInput,
  type SearchUnitInput,
} from './search.ts';
import { percentValue, type TaxRules } from './tax.ts';

const TAX: TaxRules = {
  serviceCharge: percentValue('10') as number,
  tax: percentValue('10') as number,
  mode: 'added',
  taxOnService: true,
};
const ROUNDING = { step: 1000, rounding: 'nearest' as const };

const makePlan = (overrides: Partial<SearchPlanInput> = {}): SearchPlanInput => ({
  id: 1,
  rate: { type: 'none', value: 0 },
  minNights: 1,
  maxNights: null,
  advanceDays: null,
  bookingFrom: null,
  bookingUntil: null,
  stayFrom: null,
  stayUntil: null,
  depositPercent: 30,
  balanceDueDays: 14,
  refundWindows: [{ days_before: 14, refund_percent: 100 }],
  ...overrides,
});

const makeUnit = (id: number, overrides: Partial<SearchUnitInput> = {}): SearchUnitInput => ({
  id,
  floor: null,
  ceiling: null,
  seasons: [],
  overrides: new Map(),
  weekdays: new Map(),
  takenDates: new Set(),
  plans: [makePlan()],
  ...overrides,
});

const gardenVilla = (unitCount = 3, unitOverrides: Partial<SearchUnitInput> = {}): SearchOfferInput => ({
  offerId: 'type:10',
  guestsIncluded: 2,
  maxGuests: 3,
  baseRateIdr: 1_000_000,
  extraGuestFeeIdr: 250_000,
  cleaningFeeIdr: 200_000,
  defaultMinNights: 1,
  units: Array.from({ length: unitCount }, (_, idx) => makeUnit(100 + idx, unitOverrides)),
});

describe('search pricing and availability (3.2)', () => {
  test('T-10 T-11 T-13 example stay matches exact rupiah totals with and without WELCOME10 and 26 Feb refund date', () => {
    const baseInput = {
      today: '2027-02-01',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      adults: 2,
      // Child 8 counts as 1 extra guest (>4); child 3 is free (<=4).
      childAges: [8, 3],
      rooms: 1,
      freeChildMaxAge: 4,
      rounding: ROUNDING,
      tax: TAX,
      offers: [gardenVilla(3)],
    };

    const withVoucher = evaluateSearch({
      ...baseInput,
      voucherCode: 'WELCOME10',
      voucher: {
        active: true,
        uses: 0,
        maxUses: 100,
        rooms: [],
        validFrom: null,
        validUntil: null,
        stayFrom: null,
        stayUntil: null,
        minNights: 1,
        discount: { type: 'percent', value: 10 },
      },
    });
    assert.equal('fault' in withVoucher, false);
    if ('fault' in withVoucher) return;
    assert.equal(withVoucher.nights, 2);
    assert.equal(withVoucher.voucherValid, true);
    assert.equal(withVoucher.offers.length, 1);
    const offer = withVoucher.offers[0];
    assert.ok(offer);
    // 2 * 1,000,000 + 2 * 250,000 + 200,000 = 2,700,000 -> -10% = 2,430,000 -> +10% svc +10% tax = 2,940,300.
    assert.equal(offer.totalIdr, 2_940_300);
    assert.equal(offer.originalTotalIdr, 3_267_000);
    assert.equal(offer.perNightIdr, 1_470_150);
    assert.equal(offer.roomsLeft, 3);
    assert.equal(offer.freeCancelUntil, '2027-02-26');
    assert.equal(offer.plans[0]?.payNowIdr, 882_090); // 30% deposit of 2,940,300

    const wrongVoucher = evaluateSearch({
      ...baseInput,
      voucherCode: 'WRONG99',
      voucher: null,
    });
    assert.equal('fault' in wrongVoucher, false);
    if ('fault' in wrongVoucher) return;
    assert.equal(wrongVoucher.voucherValid, false);
    assert.equal(wrongVoucher.offers[0]?.totalIdr, 3_267_000);
    assert.equal(wrongVoucher.offers[0]?.originalTotalIdr, null);
  });

  test('T-09 T-12 sorts lowest total first and caps roomsLeft at 4 for 4 or more units', () => {
    const priceyType: SearchOfferInput = {
      ...gardenVilla(5),
      offerId: 'type:20',
      baseRateIdr: 2_000_000,
    };
    const cheapUnique: SearchOfferInput = {
      offerId: 'room:55',
      guestsIncluded: 2,
      maxGuests: 2,
      baseRateIdr: 800_000,
      extraGuestFeeIdr: 0,
      cleaningFeeIdr: 0,
      defaultMinNights: 1,
      units: [makeUnit(55)],
    };
    const result = evaluateSearch({
      today: '2027-02-01',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      adults: 2,
      childAges: [],
      rooms: 1,
      freeChildMaxAge: 4,
      rounding: ROUNDING,
      tax: TAX,
      offers: [priceyType, cheapUnique],
    });
    assert.equal('fault' in result, false);
    if ('fault' in result) return;
    assert.deepEqual(
      result.offers.map((o) => o.offerId),
      ['room:55', 'type:20'],
    );
    assert.equal(result.offers[0]?.roomsLeft, 1);
    assert.equal(result.offers[1]?.roomsLeft, 4); // 5 free units capped at 4
  });

  test('T-14 returns unavailableReason and up to 4 nearby date pairs within 7 days when sold out', () => {
    const soldOutNight = new Set(['2027-03-12', '2027-03-13']);
    const result = evaluateSearch({
      today: '2027-02-01',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      adults: 2,
      childAges: [],
      rooms: 1,
      freeChildMaxAge: 4,
      rounding: ROUNDING,
      tax: TAX,
      offers: [gardenVilla(1, { takenDates: soldOutNight })],
    });
    assert.equal('fault' in result, false);
    if ('fault' in result) return;
    assert.equal(result.offers.length, 0);
    assert.equal(result.unavailableReason, 'NO_ROOMS');
    assert.equal(result.alternatives.length, 4);
    assert.deepEqual(
      result.alternatives.map((a) => `${a.checkIn}:${a.checkOut}`),
      ['2027-03-10:2027-03-12', '2027-03-14:2027-03-16', '2027-03-09:2027-03-11', '2027-03-15:2027-03-17'],
    );
  });

  test('3.2.11 suggests longer stay when MIN_NIGHTS blocks arrival', () => {
    const result = evaluateSearch({
      today: '2027-02-01',
      checkIn: '2027-03-12',
      checkOut: '2027-03-13',
      adults: 2,
      childAges: [],
      rooms: 1,
      freeChildMaxAge: 4,
      rounding: ROUNDING,
      tax: TAX,
      offers: [{ ...gardenVilla(1), defaultMinNights: 2 }],
    });
    assert.equal('fault' in result, false);
    if ('fault' in result) return;
    assert.equal(result.offers.length, 0);
    assert.equal(result.unavailableReason, 'MIN_NIGHTS');
    assert.equal(result.alternatives[0]?.checkIn, '2027-03-12');
    assert.equal(result.alternatives[0]?.checkOut, '2027-03-14');
  });

  test('enforces date limits, TOO_FEW_ADULTS, TOO_MANY_GUESTS and multi-room supply', () => {
    const common = {
      today: '2027-02-01',
      checkIn: '2027-03-12',
      checkOut: '2027-03-14',
      childAges: [],
      freeChildMaxAge: 4,
      rounding: ROUNDING,
      tax: TAX,
      offers: [gardenVilla(1)],
    };
    assert.deepEqual(evaluateSearch({ ...common, adults: 1, rooms: 2 }), { fault: 'TOO_FEW_ADULTS' });
    assert.deepEqual(
      evaluateSearch({ ...common, checkIn: '2029-01-01', checkOut: '2029-01-03', adults: 2, rooms: 1 }),
      {
        fault: 'DATE_OUT_OF_RANGE',
      },
    );

    const tooMany = evaluateSearch({ ...common, adults: 5, rooms: 1 });
    assert.equal('fault' in tooMany, false);
    if (!('fault' in tooMany)) assert.equal(tooMany.unavailableReason, 'TOO_MANY_GUESTS');

    // Asking for 2 rooms when only 1 unit exists in the hotel returns NO_ROOMS.
    const notEnoughRooms = evaluateSearch({ ...common, adults: 4, rooms: 2 });
    assert.equal('fault' in notEnoughRooms, false);
    if (!('fault' in notEnoughRooms)) assert.equal(notEnoughRooms.unavailableReason, 'NO_ROOMS');
  });

  test('freeCancelUntil, perNightIdr and payNowIdr handle edge cases', () => {
    assert.equal(freeCancelUntil([{ days_before: 14, refund_percent: 100 }], '2027-03-12', '2027-02-01'), '2027-02-26');
    // Past deadline returns null.
    assert.equal(freeCancelUntil([{ days_before: 14, refund_percent: 100 }], '2027-03-12', '2027-03-01'), null);
    // Non-refundable returns null.
    assert.equal(freeCancelUntil([], '2027-03-12', '2027-02-01'), null);
    // Half rounds up.
    assert.equal(perNightIdr(101, 2), 51);
    // Pay at hotel is 0 due now; balance due in past requires full amount today.
    assert.equal(
      payNowIdr({ total: 1_000_000, depositPercent: 0, balanceDueDays: 0, today: '2027-02-01', arrival: '2027-03-12' }),
      0,
    );
    assert.equal(
      payNowIdr({
        total: 1_000_000,
        depositPercent: 30,
        balanceDueDays: 14,
        today: '2027-03-05',
        arrival: '2027-03-12',
      }),
      1_000_000,
    );
  });
});
