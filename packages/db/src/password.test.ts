import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, isWeakPassword, verifyPassword } from './password.ts';

test('26.2.4 refuses a short, long or common password', () => {
  assert.equal(isWeakPassword('q7m2x9k4t1w'), true); // 11 characters
  assert.equal(isWeakPassword('q7m2x9k4t1wp'), false); // 12 characters
  assert.equal(isWeakPassword('x'.repeat(200)), false);
  assert.equal(isWeakPassword('x'.repeat(201)), true);
  assert.equal(isWeakPassword('password1234'), true);
  assert.equal(isWeakPassword('PassWord1234'), true);
  // 6 symbols that take 2 code units each are 6 characters, not 12.
  assert.equal(isWeakPassword('😀'.repeat(6)), true);
});

test('26.2.5 keeps a password only as an Argon2id value', async () => {
  const stored = await hashPassword('a long test password');
  assert.match(stored, /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  assert.ok(!stored.includes('a long test password'));
  assert.equal(await verifyPassword('a long test password', stored), true);
  assert.equal(await verifyPassword('a long test passwore', stored), false);
  assert.notEqual(await hashPassword('a long test password'), stored);
  assert.equal(await verifyPassword('a long test password', 'not a stored value'), false);
});
