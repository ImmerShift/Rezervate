import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatRupiah } from './money.ts';

test('writes Rupiah with thousands marks and no decimals', () => {
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(950), 'Rp 950');
  assert.equal(formatRupiah(2_940_300), 'Rp 2,940,300');
  assert.equal(formatRupiah(-1_000_000), '-Rp 1,000,000');
});

test('refuses an amount that is not a whole number', () => {
  for (const amount of [0.5, 1_000.01, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
    assert.throws(() => formatRupiah(amount), RangeError);
  }
});
