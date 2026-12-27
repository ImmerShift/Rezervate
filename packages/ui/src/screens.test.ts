import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_PATHS } from './icons/paths.ts';
import { STAFF_MENU } from './menu.ts';
import { waitPhase } from './wait.ts';

test('the menu holds the functions of Release 1 only, each with an icon (34.3.3)', () => {
  const shown = STAFF_MENU.flatMap((group) => group.items);
  assert.deepEqual(shown, [
    'alerts',
    'calendar',
    'bookings',
    'guests',
    'rooms',
    'rates',
    'ratePlans',
    'vouchers',
    'bookingSites',
    'refunds',
    'reports',
    'setup',
    'import',
    'settings',
    'staff',
  ]);
  assert.ok(shown.every((item) => item in ICON_PATHS));
});

test('a wait sign shows after 0.3 seconds and "Try again" after 10 seconds (34.4.1, 34.4.3)', () => {
  assert.equal(waitPhase(0), 'quiet');
  assert.equal(waitPhase(300), 'quiet');
  assert.equal(waitPhase(301), 'waiting');
  assert.equal(waitPhase(9999), 'waiting');
  assert.equal(waitPhase(10_000), 'no-answer');
});
