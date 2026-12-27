import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertNoOpenTransaction } from '@rezervate/db';

const KEY = /^account-([1-9]\d*)\/[0-9a-f-]{36}$/;

/**
 * Keeps files of hotels in a folder, for your own computer and the tests. The server uses cloud storage later.
 * Each key starts with the business, and each read compares it with the business of the user (24.2.5).
 */
export function createLocalFileStore(root: string) {
  return {
    async put(accountId: number, content: Uint8Array): Promise<string> {
      assertNoOpenTransaction('File storage');
      if (!Number.isSafeInteger(accountId) || accountId <= 0) throw new Error('A business number is required.');
      const key = `account-${accountId}/${randomUUID()}`;
      await mkdir(path.join(root, `account-${accountId}`), { recursive: true });
      await writeFile(path.join(root, key), content, { flag: 'wx' });
      return key;
    },

    /** Removes a file of this business. A key of another business, or a removed file, changes nothing. */
    async remove(accountId: number, key: string): Promise<void> {
      assertNoOpenTransaction('File storage');
      if (KEY.exec(key)?.[1] === String(accountId)) await rm(path.join(root, key), { force: true });
    },

    /** Returns null for a file of another business, so the answer does not show that the file exists. */
    async get(accountId: number, key: string): Promise<Buffer | null> {
      assertNoOpenTransaction('File storage');
      if (KEY.exec(key)?.[1] !== String(accountId)) return null;
      try {
        return await readFile(path.join(root, key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}

export type FileStore = ReturnType<typeof createLocalFileStore>;
