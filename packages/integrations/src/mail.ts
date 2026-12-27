import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertNoOpenTransaction } from '@rezervate/db';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export type SendEmail = (email: Email) => Promise<void>;

/**
 * For your own computer and the tests: each email becomes a file in a folder. No email leaves the computer.
 * shortcut: no email provider yet. Build file 10 adds the provider, its retries and its reports.
 */
export function createOutbox(folder: string): SendEmail {
  return async ({ to, subject, text }) => {
    assertNoOpenTransaction('Email');
    await mkdir(folder, { recursive: true });
    const name = `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID().slice(0, 8)}.txt`;
    await writeFile(path.join(folder, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { flag: 'wx' });
  };
}
