import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLogoPng, LOGO_MAX_BYTES } from './look.ts';

/** The start of a PNG file with the given size in points. */
function png(width: number, height: number, length = 64): Uint8Array {
  const file = Buffer.alloc(length);
  file.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  file.write('IHDR', 12);
  file.writeUInt32BE(width, 16);
  file.writeUInt32BE(height, 20);
  return file;
}

test('7.5.1 T-161 only a PNG of at most 1 MB and of a normal size is a logo', () => {
  assert.equal(isLogoPng(png(300, 100)), true);
  assert.equal(isLogoPng(png(300, 100, LOGO_MAX_BYTES)), true);
  assert.equal(isLogoPng(png(300, 100, LOGO_MAX_BYTES + 1)), false);
  assert.equal(isLogoPng(png(30_000, 100)), false);
  assert.equal(isLogoPng(png(0, 100)), false);
  assert.equal(isLogoPng(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), false);
  assert.equal(isLogoPng(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), false);
});
