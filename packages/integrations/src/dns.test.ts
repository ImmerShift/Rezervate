import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pointsTo } from './dns.ts';

test('7.5.4 an address works only when its record points to the service', async () => {
  const target = 'made.rezervate.test';
  const answers = async () => ['Made.Rezervate.TEST.'];
  assert.equal(await pointsTo('book.hotel.com', target, answers), true);
  assert.equal(await pointsTo('book.hotel.com', 'other.rezervate.test', answers), false);
  const none = async () => {
    throw new Error('ENOTFOUND');
  };
  assert.equal(await pointsTo('book.hotel.com', target, none), false);
});
