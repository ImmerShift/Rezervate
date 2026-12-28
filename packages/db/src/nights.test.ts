import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { sql } from 'drizzle-orm';
import { openNights, setRoomsInside, takeNights } from './nights.ts';
import { blocks, unitNights, units, unitTypes } from './schema.ts';
import { type Transaction, withAccount } from './tenant.ts';
import { createTestDatabase } from './testing.ts';

describe('nights of rooms', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let accountId: number;
  let propertyId: number;
  let villa: number;
  let v1: number;
  let v2: number;
  let other: number;
  const today = '2027-03-01';
  const march = (day: number) => `2027-03-${String(day).padStart(2, '0')}`;

  const inside = <T>(work: (tx: Transaction) => Promise<T>) => withAccount(database.pool, accountId, work);

  before(async () => {
    database = await createTestDatabase();
    ({ accountId, propertyId } = await database.addBusiness('nights'));
    await inside(async (tx) => {
      const [type] = await tx
        .insert(unitTypes)
        .values({
          accountId,
          propertyId,
          code: 'GV',
          name: 'Garden Villa',
          inventoryMode: 'pooled',
          bedrooms: 1,
          bathrooms: '1',
          guestsIncluded: 2,
          maxGuests: 2,
          baseRateIdr: 1_000_000,
        })
        .returning({ id: unitTypes.id });
      const made = await tx
        .insert(units)
        .values(
          ['VILLA', 'ROOM1', 'ROOM2', 'OTHER'].map((code) => ({
            accountId,
            propertyId,
            unitTypeId: type?.id as number,
            code,
            name: code,
          })),
        )
        .returning({ id: units.id });
      [villa, v1, v2, other] = made.map((room) => room.id) as [number, number, number, number];
    });
  });
  after(() => database.drop());

  beforeEach(async () => {
    await database.migrator.query('BEGIN');
    await database.migrator.query(`SELECT set_config('app.current_account_id', $1, true)`, [String(accountId)]);
    await database.migrator.query('DELETE FROM unit_nights');
    await database.migrator.query('DELETE FROM unit_links');
    await database.migrator.query('DELETE FROM blocks');
    await database.migrator.query('COMMIT');
    await link([v1, v2]);
  });

  const link = (parts: number[], whole = villa) =>
    inside((tx) => setRoomsInside(tx, { accountId, propertyId, wholeUnitId: whole, partUnitIds: parts, today }));

  /** Closes the room for the nights, as the request for closed dates does. */
  const close = (unitId: number, from: string, to: string) =>
    inside(async (tx) => {
      const [block] = await tx
        .insert(blocks)
        .values({ accountId, propertyId, unitId, blockType: 'closed', startDate: from, endDate: to })
        .returning({ id: blocks.id });
      const blockId = block?.id as number;
      const taken = await takeNights(tx, {
        accountId,
        propertyId,
        unitId,
        from,
        to,
        use: { kind: 'block', blockId },
      });
      if (taken) throw Object.assign(new Error('taken'), { taken });
      return blockId;
    });

  const rows = async () =>
    (await inside((tx) => tx.select().from(unitNights)))
      .map(
        (row) =>
          `${[villa, v1, v2, other].indexOf(row.unitId)}:${row.nightDate.slice(8)}${row.linkedUnitId ? 'L' : ''}`,
      )
      .sort();

  test('6.2.14 closed dates on a whole villa close each room inside it', async () => {
    await close(villa, march(10), march(12));
    assert.deepEqual(await rows(), ['0:10', '0:11', '1:10L', '1:11L', '2:10L', '2:11L']);
  });

  test('6.2.15 closed dates on 1 room close the whole villa, and not the other room', async () => {
    await close(v1, march(10), march(11));
    assert.deepEqual(await rows(), ['0:10L', '1:10']);
    // The second room is still free, and it closes the villa a second time.
    await close(v2, march(10), march(11));
    assert.deepEqual(await rows(), ['0:10L', '0:10L', '1:10', '2:10']);
  });

  test('6.5.2 refuses a taken night, names the first date and closes no night', async () => {
    await close(v1, march(12), march(13));
    await assert.rejects(close(v1, march(10), march(15)), { taken: march(12) });
    await assert.rejects(close(villa, march(10), march(15)), { taken: march(12) });
    assert.deepEqual(await rows(), ['0:12L', '1:12']);
  });

  test('6.2.17 gives the night to 1 of 2 requests that arrive at once for a villa and its room', async () => {
    const results = await Promise.allSettled([close(villa, march(20), march(21)), close(v2, march(20), march(21))]);
    assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
    const refused = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    assert.equal(refused.reason.taken, march(20));
  });

  test('6.2.17 the database refuses a double use that the program did not check', async () => {
    await close(v1, march(10), march(11));
    const itemResult = await inside((tx) => tx.execute<{ id: string }>(sql`select id from reservation_items limit 1`));
    const itemId = Number(itemResult.rows[0]?.id);
    // A direct use of the villa beside the use that its room caused.
    await assert.rejects(
      inside((tx) =>
        tx.execute(
          sql`insert into unit_nights (account_id, unit_id, night_date, kind, hold_kind, reservation_item_id, hold_expires_at)
              values (${accountId}, ${villa}, ${march(10)}, 'hold', 'web', ${itemId}, NOW() + INTERVAL '45 minutes')`,
        ),
      ),
      (error: { cause?: { code?: string } }) => error.cause?.code === '23P01',
    );
  });

  test('6.5.3 opening the dates again frees each linked room', async () => {
    const blockId = await close(villa, march(10), march(12));
    await inside((tx) => openNights(tx, blockId, today));
    assert.deepEqual(await rows(), []);
  });

  test('6.2.16 refuses a second level of rooms and a room in 2 villas', async () => {
    assert.deepEqual(await link([villa], other), { invalid: true });
    assert.deepEqual(await link([other], v1), { invalid: true });
    assert.deepEqual(await link([v1], other), { invalid: true });
    assert.deepEqual(await link([villa]), { invalid: true });
    assert.deepEqual(await link([v1, 999999]), { invalid: true });
  });

  test('6.2.18 a new link takes the nights that are in use, and is refused when both have the night', async () => {
    await link([]);
    await close(v1, march(10), march(11));
    await close(villa, march(15), march(16));
    assert.deepEqual(await link([v1]), {});
    assert.deepEqual(await rows(), ['0:10L', '0:15', '1:10', '1:15L']);

    await link([]);
    await close(v2, march(15), march(16));
    assert.deepEqual(await link([v1, v2]), { clash: march(15) });
    assert.deepEqual(await rows(), ['0:15', '1:10', '2:15']);
  });

  test('changing linked rooms keeps past linked occupancy rows as history', async () => {
    await close(v1, '2027-02-20', '2027-02-22');
    await close(v1, march(10), march(11));
    assert.deepEqual(await link([v2]), {});
    const all = (await inside((tx) => tx.select().from(unitNights)))
      .map((row) => `${[villa, v1, v2, other].indexOf(row.unitId)}:${row.nightDate}${row.linkedUnitId ? 'L' : ''}`)
      .sort();
    assert.deepEqual(all, ['0:2027-02-20L', '0:2027-02-21L', '1:2027-02-20', '1:2027-02-21', '1:2027-03-10']);
  });
});
