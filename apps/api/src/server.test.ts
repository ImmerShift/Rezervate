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

test('an error reaches the caller and the log as a code, without its message', async () => {
  const lines: string[] = [];
  const server = buildServer({
    version: 'dev',
    checks: [],
    logger: { level: 'error', stream: { write: (line: string) => lines.push(line) } },
  });
  server.get('/broken', async () => {
    throw new Error('Failed query: insert into guests\nparams: invented.guest@example.com');
  });
  server.post('/echo', async () => 'ok');

  const broken = await server.inject('/broken');
  assert.equal(broken.statusCode, 500);
  assert.equal(broken.json().code, 'INTERNAL_ERROR');
  assert.match(broken.json().request_id, /^[0-9a-f-]{36}$/);
  assert.ok(lines.length > 0);
  assert.doesNotMatch(lines.join(''), /invented\.guest|insert into/);

  const bad = await server.inject({
    method: 'POST',
    url: '/echo',
    headers: { 'content-type': 'application/json' },
    payload: '{not json',
  });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(bad.json(), { code: 'VALIDATION_FAILED' });
});
