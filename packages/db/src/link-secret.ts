// Secrets of private links, such as a booking link (4.1.2, 4.1.3, 4.1.9, 24.3.5, 24.3.6).
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Keys } from './encryption.ts';

/** 256 bits from the secure random source. Give it to the person once, and store only its hash. */
export function createLinkSecret(): { secret: string; hash: string } {
  const secret = randomBytes(32).toString('base64url');
  return { secret, hash: hashLinkSecret(secret) };
}

/**
 * Resolves the secret LINK_SIGNING_KEY used to derive booking link tokens (4.1.2).
 * Uses explicit LINK_SIGNING_KEY when configured, or deterministically derives a domain-separated key from the current master key.
 */
export function deriveLinkSigningKey(keys: Keys, explicitKey?: string | null): Buffer {
  const trimmed = explicitKey?.trim();
  if (trimmed) return createHash('sha256').update(trimmed).digest();
  const master = keys.byNumber.get(keys.current);
  if (!master) throw new Error('Current encryption key is missing.');
  return createHmac('sha256', master).update('rezervate:link-signing-key:v1').digest();
}

/**
 * 4.1.2 & 4.1.3 (T-69): Computes a booking's private link token as HMAC-SHA256(LINK_SIGNING_KEY, accountId:bookingNumber:linkVersion)
 * and its SHA-256 hash. Only `hash` is stored in the database.
 */
export function createBookingLinkToken(
  signingKey: Buffer | string,
  accountId: number,
  bookingReference: string,
  linkVersion: number,
): { token: string; hash: string } {
  const token = createHmac('sha256', signingKey)
    .update(`${accountId}:${bookingReference}:${linkVersion}`)
    .digest('base64url');
  return { token, hash: hashLinkSecret(token) };
}

/** The database keeps this value. A copy of the database then opens no link. */
export function hashLinkSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** 4.1.9 (T-90): Constant-time comparison of the token's SHA-256 hash against the stored hash. */
export function matchesLinkSecret(secret: string, storedHash: string): boolean {
  if (!storedHash || !/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  const given = Buffer.from(hashLinkSecret(secret), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}
