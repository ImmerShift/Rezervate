import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase } from '@rezervate/db';
import { refreshRates } from './exchange-rates.ts';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
before(async () => {
  database = await createTestDatabase();
});
after(() => database.drop());

const answering = (idrPerUnit: number) => async (currencies: readonly string[]) =>
  currencies.map((currency) => ({ currency, idrPerUnit }));
const aud = async () =>
  (await database.pool.query(`SELECT idr_per_unit::float8 AS rate FROM exchange_rates WHERE currency = 'AUD'`)).rows;

test('7.3.9 the job keeps 1 rate for each currency, and a failed read keeps the earlier one', async () => {
  await refreshRates(database.pool, answering(10_000));
  await refreshRates(database.pool, answering(12_500));
  assert.deepEqual(await aud(), [{ rate: 12_500 }]);
  assert.equal((await database.pool.query('SELECT 1 FROM exchange_rates')).rowCount, 7);

  const broken = async () => {
    throw new Error('The rate service is down.');
  };
  await assert.rejects(refreshRates(database.pool, broken));
  assert.deepEqual(await aud(), [{ rate: 12_500 }]);
});
