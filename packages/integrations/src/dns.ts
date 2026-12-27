// Asks the domain name system where a web address points.
import { Resolver } from 'node:dns/promises';
import { assertNoOpenTransaction } from '@rezervate/db';

export type ReadCname = (name: string) => Promise<string[]>;

const resolver = new Resolver({ timeout: 3000, tries: 2 });

/** True when the CNAME record of this name points to the target. No record and no answer are both false. */
export async function pointsTo(name: string, target: string, read: ReadCname = (of) => resolver.resolveCname(of)) {
  assertNoOpenTransaction('A DNS read');
  try {
    return (await read(name)).some((found) => found.toLowerCase().replace(/\.$/, '') === target);
  } catch {
    return false;
  }
}
