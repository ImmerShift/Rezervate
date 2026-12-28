import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numberOf } from './types.ts';

test('6.4.13 reads a typed amount with separators, also with a minus, and refuses stray decimals', () => {
  assert.equal(numberOf('1.100.000'), 1_100_000);
  assert.equal(numberOf('-100.000'), -100_000);
  assert.equal(numberOf('-100,000'), -100_000);
  assert.equal(numberOf('10000.000'), '10000.000');
  assert.equal(numberOf('12,5'), '12,5');
  assert.equal(numberOf('12,5', { decimal: true }), 12.5);
  assert.equal(numberOf('1.5', { decimal: true }), 1.5);
  assert.equal(numberOf(''), null);
});
