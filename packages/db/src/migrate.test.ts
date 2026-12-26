import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { migrate, migrationsFolder } from './migrate.ts';
import { createTestDatabase } from './testing.ts';

describe('database changes', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>;
  let folder: string;

  before(async () => {
    database = await createTestDatabase();
    folder = await mkdtemp(path.join(tmpdir(), 'rzv-migrations-'));
    await cp(migrationsFolder, folder, { recursive: true });
  });
  after(async () => {
    await database.drop();
    await rm(folder, { recursive: true, force: true });
  });

  const run = () => migrate(database.migrationUrl, folder);

  test('a second run changes nothing', async () => {
    assert.deepEqual(await run(), []);
  });

  test('a failing change leaves no part of itself behind', async () => {
    const file = path.join(folder, '9000_broken.sql');
    await writeFile(file, 'CREATE TABLE half_done (id INT); SELECT no_such_function();');
    await assert.rejects(run(), /9000_broken.sql failed/);
    const { rows } = await database.migrator.query(`SELECT to_regclass('half_done') AS found`);
    assert.equal(rows[0].found, null);
    await rm(file);
  });

  test('refuses a change file that was edited after it ran', async () => {
    await writeFile(path.join(folder, '0001_business-and-hotel.sql'), '-- edited');
    await assert.rejects(run(), /already ran and was edited/);
    await cp(migrationsFolder, folder, { recursive: true, force: true });
  });

  test('refuses a new file that sorts before a file that already ran', async () => {
    const file = path.join(folder, '0000_late.sql');
    await writeFile(file, 'SELECT 1;');
    await assert.rejects(run(), /sorts before/);
    await rm(file);
  });
});
