import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaultSearchState,
  fromSearchParams,
  readSearchState,
  resizeChildAges,
  toSearchQuery,
  validateSearch,
} from './search-state.ts';

const TODAY = '2027-02-01';

test('3.1.4 3.1.8 3.8.13 validates empty dates, date limits and adult count', () => {
  const base = defaultSearchState('en');
  assert.deepEqual(validateSearch(base, TODAY), { field: 'dates', code: 'DATES_REQUIRED' });
  assert.deepEqual(validateSearch({ ...base, checkIn: '2027-01-31', checkOut: '2027-02-02' }, TODAY), {
    field: 'dates',
    code: 'DATE_OUT_OF_RANGE',
  });
  assert.deepEqual(validateSearch({ ...base, checkIn: '2027-02-01', checkOut: '2027-05-03' }, TODAY), {
    field: 'dates',
    code: 'STAY_TOO_LONG',
  });
  assert.deepEqual(
    validateSearch({ ...base, checkIn: '2027-03-12', checkOut: '2027-03-14', adults: 1, rooms: 2 }, TODAY),
    {
      field: 'adults',
      code: 'TOO_FEW_ADULTS',
    },
  );
  assert.equal(
    validateSearch({ ...base, checkIn: '2027-03-12', checkOut: '2027-03-14', adults: 2, rooms: 2 }, TODAY),
    null,
  );
});

test('3.1.9 3.1.10 3.1.11 restores persisted state safely and drops disabled currencies', () => {
  const fallback = defaultSearchState('en');
  const saved = JSON.stringify({
    checkIn: '2027-03-12',
    checkOut: '2027-03-14',
    adults: 3,
    childAges: [8, 3],
    rooms: 2,
    voucherCode: 'WELCOME10',
    currency: 'AUD',
    language: 'id',
  });
  const restored = readSearchState(saved, fallback, ['AUD']);
  assert.deepEqual(restored, {
    checkIn: '2027-03-12',
    checkOut: '2027-03-14',
    adults: 3,
    childAges: [8, 3],
    rooms: 2,
    voucherCode: 'WELCOME10',
    currency: 'AUD',
    language: 'id',
  });
  // If AUD is no longer enabled, currency falls back to IDR without losing other fields.
  assert.equal(readSearchState(saved, fallback, ['USD']).currency, 'IDR');
  assert.equal(readSearchState('not-json', fallback, ['AUD']).adults, 2);

  // Stale past dates and impossible calendar dates are cleared safely.
  const expired = readSearchState(saved, fallback, ['AUD'], 9, '2027-04-01');
  assert.equal(expired.checkIn, '');
  assert.equal(expired.checkOut, '');
  const impossible = fromSearchParams({ check_in: '2027-99-99', check_out: '2027-02-31' }, fallback);
  assert.equal(impossible.checkIn, '');
  assert.equal(impossible.checkOut, '');
});

test('round-trips search params and resizes child ages while keeping existing values', () => {
  const state = {
    ...defaultSearchState('en'),
    checkIn: '2027-03-12',
    checkOut: '2027-03-14',
    adults: 2,
    childAges: [8, 3],
    rooms: 1,
    voucherCode: 'welcome10',
  };
  const query = new URLSearchParams(toSearchQuery(state, 'ubud'));
  assert.equal(query.get('hotel'), 'ubud');
  assert.equal(query.get('voucher_code'), 'WELCOME10');
  assert.equal(query.get('child_ages'), '8,3');

  const back = fromSearchParams(Object.fromEntries(query.entries()), defaultSearchState('en'));
  assert.deepEqual(back.childAges, [8, 3]);
  assert.equal(back.checkIn, '2027-03-12');
  assert.equal(back.voucherCode, 'WELCOME10');

  assert.deepEqual(resizeChildAges([8, 3], 3), [8, 3, 5]);
  assert.deepEqual(resizeChildAges([8, 3], 1), [8]);
});
