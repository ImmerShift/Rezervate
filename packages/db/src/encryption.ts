// Fields that the database holds only in encrypted form (24.3.2). AES-256-GCM.
// A stored value is "v<key number>:<iv>:<tag>:<data>", so each value records its key (24.3.7).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ERROR_CODES, SettingsError } from '@rezervate/shared';

export interface Keys {
  /** New values use this key: the one with the highest number. */
  current: number;
  byNumber: ReadonlyMap<number, Buffer>;
}

/** The place of a value. A value copied to another row, business or column does not open. */
export interface Place {
  table: string;
  column: string;
  accountId: number;
  /** Take the number from the sequence before the insert. */
  rowId: number;
}

export class UnreadableValueError extends Error {
  readonly code = ERROR_CODES.valueUnreadable;

  constructor(place: Place, reason: string) {
    const { table, column, accountId, rowId } = place;
    super(`Cannot open a value of ${table}.${column}, business ${accountId}, row ${rowId}: ${reason}`);
    this.name = 'UnreadableValueError';
  }
}

/**
 * Reads the setting ENCRYPTION_KEYS, for example "1:<key>,2:<key>". Each key is 32 random bytes in base64.
 * The keys stay outside the database and the code (24.3.3).
 */
export function readKeys(setting: string | undefined): Keys {
  const wrong = () => new SettingsError([{ name: 'ENCRYPTION_KEYS', problem: setting ? 'is wrong' : 'is missing' }]);
  const byNumber = new Map<number, Buffer>();
  for (const entry of (setting ?? '').split(',')) {
    const match = /^\s*([1-9]\d{0,5}):([A-Za-z0-9+/]{43}=)\s*$/.exec(entry);
    if (!match) throw wrong();
    const number = Number(match[1]);
    const key = Buffer.from(match[2] as string, 'base64');
    // The same key under a new number would keep a leaked key in use.
    if (byNumber.has(number) || [...byNumber.values()].some((other) => other.equals(key))) throw wrong();
    byNumber.set(number, key);
  }
  return { current: Math.max(...byNumber.keys()), byNumber };
}

const context = ({ table, column, accountId, rowId }: Place) => Buffer.from(`${table}.${column}:${accountId}:${rowId}`);

export function sealValue(keys: Keys, plain: string, place: Place): string {
  const key = keys.byNumber.get(keys.current) as Buffer;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(context(place));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [`v${keys.current}`, ...[iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'))].join(':');
}

export function keyNumberOf(stored: string): number | null {
  const match = /^v([1-9]\d*):/.exec(stored);
  return match ? Number(match[1]) : null;
}

type Alert = (error: UnreadableValueError) => void;

// Section K sends this to the team by email and WhatsApp (M36). Until then it goes to the log.
const logAlert: Alert = (error) => console.error(`ALERT ${error.code}: ${error.message}`);

/** Opens a value. A value that cannot open alerts the team and throws (24.3.9). */
export function openValue(keys: Keys, stored: string, place: Place, alert: Alert = logAlert): string {
  const fail = (reason: string): never => {
    const error = new UnreadableValueError(place, reason);
    alert(error);
    throw error;
  };

  const [, iv, tag, data] = stored.split(':');
  const number = keyNumberOf(stored);
  if (number === null || !iv || !tag || data === undefined) return fail('it is not an encrypted value');
  const key = keys.byNumber.get(number);
  if (!key) return fail(`key ${number} is not in ENCRYPTION_KEYS`);

  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), { authTagLength: 16 })
      .setAAD(context(place))
      .setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return fail(`key ${number} does not open it`);
  }
}
