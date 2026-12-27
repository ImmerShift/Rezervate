import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizePhone } from './phone.ts';

test('the ways to write 1 phone number give the same value', () => {
  for (const text of [
    '0812-3456-7890',
    '+62 812 3456 7890',
    '6281234567890',
    '0062 (812) 34567890',
    '+62 0812 3456 7890',
  ]) {
    assert.equal(normalizePhone(text), '+6281234567890', text);
  }
  assert.equal(normalizePhone('+61 400 000 000'), '+61400000000');
  for (const text of ['', 'made', '12345', '+0812345678', '081234567890123456']) {
    assert.equal(normalizePhone(text), null, text);
  }
});
