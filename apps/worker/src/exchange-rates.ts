// Reads the market rates and keeps the newest one of each currency (7.3.9).
import type { Pool } from '@rezervate/db';
import { CURRENCIES } from '@rezervate/domain';
import { fetchIdrRates } from '@rezervate/integrations';

/** Safe to run 2 times. A failure changes nothing, so the earlier rates stay. */
export async function refreshRates(pool: Pool, read = fetchIdrRates, now = new Date()) {
  // Before the database work, because no outside call runs inside a transaction.
  const rates = await read(CURRENCIES);
  await pool.query(
    `INSERT INTO exchange_rates (currency, idr_per_unit, fetched_at)
     SELECT currency, rate, $3 FROM unnest($1::text[], $2::numeric[]) AS new (currency, rate)
     ON CONFLICT (currency) DO UPDATE SET idr_per_unit = EXCLUDED.idr_per_unit, fetched_at = EXCLUDED.fetched_at`,
    [rates.map((rate) => rate.currency), rates.map((rate) => rate.idrPerUnit), now],
  );
}
