// Asks the domain name system where a web address points and verifies email sending domain records (7.5.4, 23.3.2).
import { Resolver } from 'node:dns/promises';
import { assertNoOpenTransaction } from '@rezervate/db';

export type ReadCname = (name: string) => Promise<string[]>;
export type ReadTxt = (name: string) => Promise<string[][]>;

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

export interface EmailDomainAuthResult {
  domain: string;
  spf: boolean;
  dkim: boolean;
  dmarc: boolean;
  ok: boolean;
}

/**
 * Verifies SPF, DKIM and DMARC DNS TXT records for the outbound sending domain (23.3.2, T-402).
 * Runs strictly outside any DB transaction.
 */
export async function checkEmailDomainAuth(
  domain: string,
  dkimSelector = 'rezervate',
  readTxt: ReadTxt = (host) => resolver.resolveTxt(host),
): Promise<EmailDomainAuthResult> {
  assertNoOpenTransaction('A DNS TXT read');
  const clean = domain.trim().toLowerCase().replace(/\.$/, '');
  const fetchJoined = async (host: string): Promise<string[]> => {
    try {
      const records = await readTxt(host);
      return records.map((chunks) => chunks.join('').trim());
    } catch {
      return [];
    }
  };

  const [rootTxt, dkimTxt, dmarcTxt] = await Promise.all([
    fetchJoined(clean),
    fetchJoined(`${dkimSelector}._domainkey.${clean}`),
    fetchJoined(`_dmarc.${clean}`),
  ]);

  const spf = rootTxt.some((r) => /^v=spf1\b/i.test(r));
  const dkim = dkimTxt.some((r) => /\bv=DKIM1\b/i.test(r) && /\bp=[A-Za-z0-9+/=]+/i.test(r));
  const dmarc = dmarcTxt.some((r) => /^v=DMARC1\b/i.test(r));
  return { domain: clean, spf, dkim, dmarc, ok: spf && dkim && dmarc };
}
