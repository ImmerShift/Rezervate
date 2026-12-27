import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAddress, isPublicAddress, publicLookup, type Send, safeGet, UnsafeAddressError } from './safe-fetch.ts';

test('a private, local or special address is not public', () => {
  for (const address of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:8.8.8.8',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'not an address',
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test('only a plain public website address opens', () => {
  for (const address of [
    'ftp://example.com/',
    'file:///etc/passwd',
    'http://localhost/',
    'http://intranet/',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://[::1]/',
    'http://169.254.169.254/latest/meta-data',
    'https://user:secret@example.com/',
    'https://example.com:8080/',
  ]) {
    assert.throws(() => checkAddress(new URL(address)), UnsafeAddressError, address);
  }
  assert.ok(checkAddress(new URL('https://example.com/page')));
});

test('a name that points to a private address gives no connection', async () => {
  const resolve = ((_name: string, _options: object, done: (error: null, found: object[]) => void) =>
    done(null, [
      { address: '8.8.8.8', family: 4 },
      { address: '10.0.0.1', family: 4 },
    ])) as never;
  const error = await new Promise((got) => publicLookup(resolve)('evil.example', { all: true }, got));
  assert.ok(error instanceof UnsafeAddressError);
});

test('a redirect to a private address is refused', async () => {
  const send: Send = async () => ({ status: 302, type: '', location: 'http://127.0.0.1/', body: Buffer.alloc(0) });
  const read = safeGet(new URL('https://example.com/'), 100, AbortSignal.timeout(1000), send);
  await assert.rejects(read, UnsafeAddressError);
});
