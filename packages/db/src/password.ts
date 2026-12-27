// Staff passwords (26.2.4, 26.2.5). The Argon2id values are from handover document 02, SEC-02.
import { argon2, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const derive = promisify(argon2);
const SETTINGS = { memory: 65_536, passes: 3, parallelism: 1, tagLength: 32 };

const COMMON = new Set(readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8').split('\n'));

/** The same password from a different keyboard must give the same value. */
const normal = (password: string) => password.normalize('NFKC');

export function isWeakPassword(password: string): boolean {
  const length = [...normal(password)].length;
  return length < 12 || length > 200 || COMMON.has(normal(password).toLowerCase());
}

// No letters and digits that look the same, so a person can read it from a paper.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

export function temporaryPassword(): string {
  const part = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

const base64 = (value: Buffer) => value.toString('base64').replaceAll('=', '');

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const hash = await derive('argon2id', { ...SETTINGS, message: normal(password), nonce });
  const { memory, passes, parallelism } = SETTINGS;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${base64(nonce)}$${base64(hash)}`;
}

/** The stored value holds its own settings, so a later change of SETTINGS keeps old passwords valid. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const match = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(stored);
  if (!match) return false;
  const [, memory, passes, parallelism, nonce, hash] = match as unknown as string[];
  const expected = Buffer.from(hash as string, 'base64');
  const given = await derive('argon2id', {
    message: normal(password),
    nonce: Buffer.from(nonce as string, 'base64'),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expected.length,
  });
  return timingSafeEqual(given, expected);
}
