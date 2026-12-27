import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDatabase, properties, withAccount } from '@rezervate/db';
import { requireHotel } from './hotel-scope.ts';
import { buildServer } from './server.ts';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
before(async () => {
  database = await createTestDatabase();
});
after(() => database.drop());

test('24.2.2 a typed business number has no effect on which hotel answers', async () => {
  const a = await database.addBusiness('hotel-a');
  const b = await database.addBusiness('hotel-b');
  const server = buildServer({ version: 'test', checks: [] });
  // A route that only this test adds.
  server.route({
    method: ['GET', 'POST'],
    url: '/hotels',
    preHandler: requireHotel(database.pool, 'rezervate.test'),
    handler: (request) =>
      withAccount(database.pool, request.accountId as number, async (tx) =>
        (await tx.select().from(properties)).map((hotel) => hotel.name),
      ),
  });

  const typed = await server.inject({
    method: 'POST',
    // A different computer. Its header with a forwarded address does not count.
    remoteAddress: '203.0.113.5',
    url: `/hotels?account_id=${b.accountId}&accountId=${b.accountId}`,
    headers: {
      host: 'hotel-a.rezervate.test:3001',
      'x-account-id': String(b.accountId),
      'x-forwarded-host': 'hotel-b.rezervate.test',
    },
    payload: { account_id: b.accountId, accountId: b.accountId, property_id: b.propertyId },
  });
  assert.equal(typed.statusCode, 200);
  assert.deepEqual(typed.json(), ['Hotel hotel-a']);
  assert.notEqual(a.accountId, b.accountId);

  // The website runs on the same computer and passes on the address that the person typed.
  const passedOn = await server.inject({
    url: '/hotels',
    headers: { host: '127.0.0.1:3001', 'x-forwarded-host': 'hotel-b.rezervate.test' },
  });
  assert.deepEqual(passedOn.json(), ['Hotel hotel-b']);

  const unknown = await server.inject({ url: '/hotels', headers: { host: 'nobody.rezervate.test' } });
  assert.equal(unknown.statusCode, 404);
  assert.deepEqual(unknown.json(), { code: 'NOT_FOUND' });
});
