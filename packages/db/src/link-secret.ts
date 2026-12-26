// Secrets of private links, such as a booking link (24.3.5, 24.3.6).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** 256 bits from the secure random source. Give it to the person once, and store only its hash. */
export function createLinkSecret(): { secret: string; hash: string } {
  const secret = randomBytes(32).toString('base64url');
  return { secret, hash: hashLinkSecret(secret) };
}

/** The database keeps this value. A copy of the database then opens no link. */
export function hashLinkSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export function matchesLinkSecret(secret: string, storedHash: string): boolean {
  const given = Buffer.from(hashLinkSecret(secret), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}
