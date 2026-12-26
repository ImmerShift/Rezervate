import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_PATHS } from './icons/paths.ts';
import { releaseOneMenu, STAFF_MENU } from './menu.ts';
import { waitPhase } from './wait.ts';

test('the Release 1 menu holds no function of a later release (34.3.3)', () => {
  const shown = releaseOneMenu().flatMap((group) => group.items.map((item) => item.key));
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
  assert.ok(releaseOneMenu().every((group) => group.items.every((item) => item.icon in ICON_PATHS)));
});

test('the menu list still holds the 22 modules of the design and the alert list', () => {
  const all = STAFF_MENU.flatMap((group) => group.items.map((item) => item.key));
  assert.equal(all.length, 23);
  assert.equal(new Set(all).size, all.length);
});

test('a wait sign shows after 0.3 seconds and "Try again" after 10 seconds (34.4.1, 34.4.3)', () => {
  assert.equal(waitPhase(0), 'quiet');
  assert.equal(waitPhase(300), 'quiet');
  assert.equal(waitPhase(301), 'waiting');
  assert.equal(waitPhase(9999), 'waiting');
  assert.equal(waitPhase(10_000), 'no-answer');
});
