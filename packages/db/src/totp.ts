// Codes from an authenticator app: RFC 6238 with SHA-1, 6 digits, 30 seconds. The common apps use these values.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

/** 160 random bits, written in the letters that the apps read (base32). */
export function createTotpSecret(): string {
  let bits = 0n;
  for (const byte of randomBytes(20)) bits = (bits << 8n) | BigInt(byte);
  return Array.from({ length: 32 }, (_, i) => ALPHABET[Number((bits >> BigInt(155 - i * 5)) & 31n)]).join('');
}

function bytesOf(secret: string): Buffer {
  const bits = [...secret].map((letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
}

export function totpCode(secret: string, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac('sha1', bytesOf(secret)).update(message).digest();
  const offset = (hash.at(-1) as number) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const totpCounter = (time: Date) => Math.floor(time.getTime() / 1000 / STEP_SECONDS);

/**
 * The counter of the code, or null. 1 step before and after counts, for a clock that is a little wrong.
 * A counter at or before `used` never counts, so each code works 1 time (26.3.4).
 */
export function matchTotp(secret: string, code: string, time: Date, used: number | null): number | null {
  const now = totpCounter(time);
  for (const counter of [now - 1, now, now + 1]) {
    if (used !== null && counter <= used) continue;
    const expected = Buffer.from(totpCode(secret, counter));
    const given = Buffer.from(code);
    if (given.length === expected.length && timingSafeEqual(given, expected)) return counter;
  }
  return null;
}
