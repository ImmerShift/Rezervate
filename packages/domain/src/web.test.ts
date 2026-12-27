import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOKING_PREFIX, isCustomDomain, keepTimes } from './web.ts';

test('7.5.4 a custom address is a full name outside our own domain', () => {
  for (const good of ['book.yourhotel.com', 'yourhotel.co.id', 'xn--bcher-kva.example.xn--p1ai']) {
    assert.equal(isCustomDomain(good, 'rezervate.test'), true, good);
  }
  const bad = [
    'rezervate.test',
    'other.rezervate.test',
    'localhost',
    '10.0.0.1',
    'https://book.yourhotel.com',
    'book.yourhotel.com/rooms',
    'Book.yourhotel.com',
    '-a.com',
    `${'a'.repeat(64)}.com`,
  ];
  for (const value of bad) assert.equal(isCustomDomain(value, 'rezervate.test'), false, value);
});

test('7.5.6 booking numbers start with 2 to 6 capital letters', () => {
  assert.ok(['AB', 'ABCDEF'].every((value) => BOOKING_PREFIX.test(value)));
  assert.ok(!['A', 'ABCDEFG', 'A1', 'ab'].some((value) => BOOKING_PREFIX.test(value)));
});

test('7.5.8, 7.5.9 data stays 30 days and 60 months when the owner chose nothing', () => {
  assert.deepEqual(keepTimes({}), { id_photo_keep_days: 30, guest_data_keep_months: 60 });
  assert.deepEqual(keepTimes({ id_photo_keep_days: 0, guest_data_keep_months: 12 }), {
    id_photo_keep_days: 0,
    guest_data_keep_months: 12,
  });
});
