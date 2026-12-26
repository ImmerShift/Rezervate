import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createPool, pingDatabase } from '@rezervate/db';
import { databaseUrl, readSettings, redisUrl } from '@rezervate/shared';
import { Redis } from 'ioredis';
import { buildServer } from './server.ts';

const config = readSettings({ DATABASE_URL: databaseUrl, REDIS_URL: redisUrl });
const pool = createPool(config.DATABASE_URL);
const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
after(async () => {
  await pool.end();
  redis.disconnect();
});

test('25.3.7 the health address shows the running version with a real database and queue', async () => {
  const server = buildServer({ version: '1.2.3', checks: [() => pingDatabase(pool), () => redis.ping()] });
  const response = await server.inject('/health');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok', version: '1.2.3' });
});

test('the health address says down, without details, when the database does not answer', async () => {
  // Nothing listens on port 1.
  const deadPool = createPool('postgres://nobody:nothing@127.0.0.1:1/none');
  const server = buildServer({ version: '1.2.3', checks: [() => pingDatabase(deadPool)] });
  const response = await server.inject('/health');
  await deadPool.end();
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'down', version: '1.2.3' });
});

test('the health address answers within 2 seconds when a part hangs', async () => {
  const server = buildServer({ version: 'dev', checks: [() => new Promise(() => {})] });
  const started = Date.now();
  const response = await server.inject('/health');
  assert.equal(response.statusCode, 503);
  assert.ok(Date.now() - started < 2000);
});
