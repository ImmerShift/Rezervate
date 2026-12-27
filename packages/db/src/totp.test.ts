import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTotpSecret, matchTotp, totpCode, totpCounter } from './totp.ts';

// The secret "12345678901234567890" and the times of the test values in RFC 6238, appendix B.
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const at = (seconds: number) => new Date(seconds * 1000);

test('26.3.4 gives the codes of the RFC 6238 test values', () => {
  for (const [seconds, code] of [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ] as const) {
    assert.equal(totpCode(SECRET, totpCounter(at(seconds))), code, String(seconds));
  }
});

test('26.3.4 a code counts 1 step early or late, and only 1 time', () => {
  const now = at(1111111111);
  const counter = totpCounter(now);
  const code = totpCode(SECRET, counter);
  assert.equal(matchTotp(SECRET, code, now, null), counter);
  assert.equal(matchTotp(SECRET, code, at(1111111141), null), counter);
  assert.equal(matchTotp(SECRET, code, at(1111111171), null), null);
  assert.equal(matchTotp(SECRET, code, now, counter), null);
  assert.equal(matchTotp(SECRET, '000000', now, null), null);
  assert.equal(matchTotp(SECRET, '', now, null), null);
});

test('a new secret has 160 random bits in base32', () => {
  assert.match(createTotpSecret(), /^[A-Z2-7]{32}$/);
  assert.notEqual(createTotpSecret(), createTotpSecret());
});
