import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatEstimate, formatNightCell, formatRupiah } from './money.ts';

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

test('3.1.11 3.1.13 formats display currency estimates and compact date-cell prices', () => {
  assert.equal(formatEstimate(1_210_000, 'AUD', 10_500), '~AUD 115');
  assert.equal(formatEstimate(10_000, 'GBP', 21_000), '~GBP 1');
  assert.equal(formatNightCell(1_210_000), '1,210k');
  assert.equal(formatNightCell(1_159_950), '1,160k');
  assert.equal(formatNightCell(1_210_000, { code: 'AUD', idr_per_unit: 10_500 }), '~115');
  assert.equal(formatNightCell(10_000, { code: 'GBP', idr_per_unit: 21_000 }), '~1');
  assert.throws(() => formatEstimate(1_000_000, 'AUD', 0), RangeError);
});
