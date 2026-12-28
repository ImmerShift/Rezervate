import assert from 'node:assert/strict';
import { test } from 'node:test';
import { percentValue, type TaxRules, withTax } from './tax.ts';

const rules: TaxRules = { serviceCharge: 1000, tax: 1000, mode: 'added', taxOnService: true };

test('7.3.4 T-156 a price of 1,000,000 with 10 and 10 added gives 1,210,000', () => {
  assert.deepEqual(withTax(1_000_000, rules), {
    price: 1_000_000,
    serviceCharge: 100_000,
    tax: 110_000,
    total: 1_210_000,
  });
  assert.equal(withTax(1_000_000, { ...rules, taxOnService: false }).total, 1_200_000);
});

test('7.3.2 with included prices the total stays the price, and the parts add up', () => {
  assert.deepEqual(withTax(1_210_000, { ...rules, mode: 'included' }), {
    price: 1_000_000,
    serviceCharge: 100_000,
    tax: 110_000,
    total: 1_210_000,
  });
  for (const amount of [0, 1, 999_999, 123_456_789]) {
    for (const taxOnService of [true, false]) {
      const parts = withTax(amount, { serviceCharge: 1050, tax: 1100, mode: 'included', taxOnService });
      assert.equal(parts.total, amount);
    }
  }
  // When tax is 0%, tax must never become -1 or +1 from rounding.
  for (const amount of [0, 17_000, 100_000, 100_006, 1_250_000]) {
    for (const serviceCharge of [0, 1000, 1100, 1500]) {
      for (const taxOnService of [true, false]) {
        const parts = withTax(amount, { serviceCharge, tax: 0, mode: 'included', taxOnService });
        assert.equal(parts.tax, 0);
        assert.equal(parts.total, amount);
        assert.ok(parts.price >= 0 && parts.serviceCharge >= 0);
      }
    }
  }
});

test('3.8.2 a half rupiah rounds up, and only whole rupiah go in', () => {
  // 5 percent of 10 is 0.5.
  assert.equal(withTax(10, { ...rules, serviceCharge: 500, tax: 0 }).serviceCharge, 1);
  assert.throws(() => withTax(1.5, rules));
  assert.throws(() => withTax(-1, rules));
});

test('7.3.1 a percent is 0 to 30 with at most 2 decimals', () => {
  assert.equal(percentValue('10.00'), 1000);
  assert.equal(percentValue('7.5'), 750);
  assert.equal(percentValue('0'), 0);
  assert.equal(percentValue('30'), 3000);
  for (const text of ['31', '30.01', '-1', '', '10,5', '1.234', 'ten']) assert.equal(percentValue(text), null, text);
});
