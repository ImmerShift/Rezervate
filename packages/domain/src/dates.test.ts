import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, addYears, nightCount, nightsBetween, todayIn } from './dates.ts';

test('3.8.3 today is the date in the time zone of the hotel', () => {
  const now = new Date('2027-02-28T16:30:00Z');
  assert.equal(todayIn('Asia/Makassar', now), '2027-03-01');
  assert.equal(todayIn('UTC', now), '2027-02-28');
});

test('6.5.6 the nights end before the day on which the room opens again', () => {
  assert.deepEqual(nightsBetween('2028-02-28', '2028-03-01'), ['2028-02-28', '2028-02-29']);
  assert.deepEqual(nightsBetween('2027-03-10', '2027-03-10'), []);
  assert.equal(nightCount('2027-01-01', '2028-01-02'), 366);
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
});

test('6.4.12 moves a date by years, and 29 February becomes 28 February', () => {
  assert.equal(addYears('2027-03-12', 1), '2028-03-12');
  assert.equal(addYears('2028-02-29', 1), '2029-02-28');
  assert.equal(addYears('2028-02-29', 4), '2032-02-29');
});
