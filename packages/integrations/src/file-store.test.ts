import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createTestDatabase, withAccount } from '@rezervate/db';
import { createLocalFileStore } from './file-store.ts';

let folder: string;
let database: Awaited<ReturnType<typeof createTestDatabase>>;
before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'rzv-files-'));
  database = await createTestDatabase();
});
after(async () => {
  await database.drop();
  await rm(folder, { recursive: true, force: true });
});

test('24.2.5 a stored file goes only to the business that owns it', async () => {
  const store = createLocalFileStore(folder);
  const key = await store.put(1, Buffer.from('invented passport scan'));

  assert.equal((await store.get(1, key))?.toString(), 'invented passport scan');
  await store.remove(2, key);
  assert.ok(await store.get(1, key), 'another business cannot remove the file');
  assert.equal(await store.get(2, key), null);
  // A changed key must not reach a file of another business.
  assert.equal(await store.get(2, `account-2/../${key}`), null);
  assert.equal(await store.get(1, `${key}/../../../etc/passwd`), null);
  assert.equal(await store.get(1, 'account-1/00000000-0000-0000-0000-000000000000'), null);
  await store.remove(1, key);
  assert.equal(await store.get(1, key), null);
});

test('25.1.3 a call to another service fails while a database transaction is open', async () => {
  const store = createLocalFileStore(folder);
  const { accountId } = await database.addBusiness('hotel-c');
  await assert.rejects(
    withAccount(database.pool, accountId, () => store.put(accountId, Buffer.from('x'))),
    /transaction is open/,
  );
  // After the transaction, the same call works.
  await store.put(accountId, Buffer.from('x'));
});

test('25.1.3 the standard fetch also fails while a database transaction is open', async () => {
  const { accountId } = await database.addBusiness('hotel-d');
  await assert.rejects(
    withAccount(database.pool, accountId, () => fetch('http://127.0.0.1:1')),
    /transaction is open/,
  );
});
