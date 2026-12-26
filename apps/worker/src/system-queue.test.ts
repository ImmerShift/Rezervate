import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readSettings, redisUrl } from '@rezervate/shared';
import { QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import { startSystemQueue } from './system-queue.ts';

const { REDIS_URL } = readSettings({ REDIS_URL: redisUrl });
// A prefix of its own, so the test does not take jobs of a running worker.
const prefix = `test-${process.pid}-${Date.now()}`;
const system = startSystemQueue(REDIS_URL, prefix);
const eventsConnection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
const events = new QueueEvents('system', { connection: eventsConnection, prefix });

after(async () => {
  await events.close();
  eventsConnection.disconnect();
  await system.queue.obliterate({ force: true });
  await system.close();
});

test('the worker runs the test job', { timeout: 10_000 }, async () => {
  await events.waitUntilReady();
  const job = await system.queue.add('ping', {});
  assert.equal(await job.waitUntilFinished(events, 5000), 'pong');
});

test('the worker refuses a job that it does not know', { timeout: 10_000 }, async () => {
  await events.waitUntilReady();
  const job = await system.queue.add('unknown', {}, { attempts: 1 });
  await assert.rejects(job.waitUntilFinished(events, 5000), /Unknown job/);
});
