import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RATE_LIFE_MS, shownRate } from './currency.ts';

const now = new Date('2026-07-01T00:00:00Z');
const aged = (ms: number) => ({ idrPerUnit: 10_500, fetchedAt: new Date(now.getTime() - ms) });

test('7.3.10 7.3.11 T-158 a currency hides after 72 hours, and a fixed rate brings it back', () => {
  assert.equal(shownRate(undefined, aged(RATE_LIFE_MS), now), 10_500);
  assert.equal(shownRate(undefined, aged(RATE_LIFE_MS + 1), now), null);
  assert.equal(shownRate(undefined, undefined, now), null);
  assert.equal(shownRate(11_000, aged(RATE_LIFE_MS + 1), now), 11_000);
});
