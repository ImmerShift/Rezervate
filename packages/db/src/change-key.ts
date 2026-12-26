// Seals each encrypted value again with the current key (24.3.4). A person runs it, as database administrator.
import pg from 'pg';
import { type Keys, keyNumberOf, openValue, sealValue } from './encryption.ts';

/**
 * Each column of the database that holds encrypted values. Its table has `id`, and `account_id` when it
 * is not `accounts`. A test fails when a column that ends in _enc is not in this list.
 */
export const ENCRYPTED_COLUMNS: readonly { table: string; column: string }[] = [];

export interface ChangeKeyResult {
  changed: number;
  /** Values that no key opens. They stay as they are. */
  unreadable: number;
  /** How many values still use each key. Remove a key only when its count is 0. */
  valuesByKey: Map<number, number>;
}

/**
 * Works in small batches, and each batch is saved at once. After a stop, run it again: it continues
 * with the values that still use an older key (24.3.8).
 */
export async function changeKey(
  client: pg.Client | pg.PoolClient,
  keys: Keys,
  columns = ENCRYPTED_COLUMNS,
  { batchSize = 100, afterBatch = async () => {} } = {},
): Promise<ChangeKeyResult> {
  const result: ChangeKeyResult = { changed: 0, unreadable: 0, valuesByKey: new Map() };

  for (const { table, column } of columns) {
    const name = pg.escapeIdentifier(table);
    const field = pg.escapeIdentifier(column);
    // With row rules in force, this would skip rows without a word, and the team could remove a key too early.
    const rules = await client.query<{ active: boolean }>('SELECT row_security_active($1) AS active', [table]);
    if (rules.rows[0]?.active !== false) {
      throw new Error(`Cannot see each row of ${table}. Use the database administrator.`);
    }
    const account = table === 'accounts' ? 'id' : 'account_id';

    let after = 0;
    for (;;) {
      const { rows } = await client.query<{ id: string; account: string; value: string }>(
        `SELECT id, ${account} AS account, ${field} AS value FROM ${name}
         WHERE ${field} IS NOT NULL AND id > $1 AND NOT starts_with(${field}, $2)
         ORDER BY id LIMIT $3`,
        [after, `v${keys.current}:`, batchSize],
      );
      if (rows.length === 0) break;

      for (const row of rows) {
        after = Number(row.id);
        const place = { table, column, accountId: Number(row.account) };
        let plain: string;
        try {
          plain = openValue(keys, row.value, place);
        } catch {
          result.unreadable += 1;
          continue;
        }
        // The old value in WHERE keeps a change that someone saved in the meantime.
        const saved = await client.query(`UPDATE ${name} SET ${field} = $1 WHERE id = $2 AND ${field} = $3`, [
          sealValue(keys, plain, place),
          row.id,
          row.value,
        ]);
        result.changed += saved.rowCount ?? 0;
      }
      await afterBatch();
    }

    const counts = await client.query<{ value: string }>(
      `SELECT ${field} AS value FROM ${name} WHERE ${field} IS NOT NULL`,
    );
    for (const { value } of counts.rows) {
      const number = keyNumberOf(value) ?? 0;
      result.valuesByKey.set(number, (result.valuesByKey.get(number) ?? 0) + 1);
    }
  }
  return result;
}
