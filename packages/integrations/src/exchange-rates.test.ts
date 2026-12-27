import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchIdrRates } from './exchange-rates.ts';

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test('7.3.9 the rate is rupiah for 1 unit, and the second address helps when the first fails', async () => {
  const asked: string[] = [];
  const get = (async (address: string) => {
    asked.push(address);
    return asked.length === 1 ? answer({}, 503) : answer({ idr: { aud: 0.0001, usd: 0.00008 } });
  }) as unknown as typeof fetch;
  assert.deepEqual(await fetchIdrRates(['AUD', 'USD'], get), [
    { currency: 'AUD', idrPerUnit: 10_000 },
    { currency: 'USD', idrPerUnit: 12_500 },
  ]);
  assert.equal(asked.length, 2);
});

test('7.3.10 a missing or wrong rate is a failure, so the earlier rate stays', async () => {
  for (const body of [{}, { idr: {} }, { idr: { aud: 0 } }, { idr: { aud: '1' } }]) {
    const get = (async () => answer(body)) as unknown as typeof fetch;
    await assert.rejects(fetchIdrRates(['AUD'], get), /no rate/);
  }
});
