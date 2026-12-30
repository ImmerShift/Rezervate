import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkEmailDomainAuth, pointsTo } from './dns.ts';

test('23.3.2 T-402 verifies SPF, DKIM and DMARC DNS TXT records on the sending domain', async () => {
  const valid = await checkEmailDomainAuth('mail.rezervate.com', 'rzv1', async (host) => {
    if (host === 'mail.rezervate.com') return [['v=spf1 include:_spf.rezervate.com ~all']];
    if (host === 'rzv1._domainkey.mail.rezervate.com') return [['v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A']];
    if (host === '_dmarc.mail.rezervate.com') return [['v=DMARC1; p=quarantine; rua=mailto:dmarc@rezervate.com']];
    return [];
  });
  assert.deepEqual(valid, { domain: 'mail.rezervate.com', spf: true, dkim: true, dmarc: true, ok: true });

  const missingDmarc = await checkEmailDomainAuth('mail.rezervate.com', 'rzv1', async (host) => {
    if (host === 'mail.rezervate.com') return [['v=spf1 ~all']];
    if (host === 'rzv1._domainkey.mail.rezervate.com') return [['v=DKIM1; p=abc123']];
    throw new Error('ENOTFOUND');
  });
  assert.equal(missingDmarc.ok, false);
  assert.equal(missingDmarc.dmarc, false);
});

test('7.5.4 an address works only when its record points to the service', async () => {
  const target = 'made.rezervate.test';
  const answers = async () => ['Made.Rezervate.TEST.'];
  assert.equal(await pointsTo('book.hotel.com', target, answers), true);
  assert.equal(await pointsTo('book.hotel.com', 'other.rezervate.test', answers), false);
  const none = async () => {
    throw new Error('ENOTFOUND');
  };
  assert.equal(await pointsTo('book.hotel.com', target, none), false);
});
