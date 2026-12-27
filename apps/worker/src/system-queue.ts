import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';

/** Jobs of the system itself. Each job must be safe to run two times. */
export function startSystemQueue(
  redisUrl: string,
  prefix = 'rezervate',
  jobs: Record<string, () => Promise<unknown>> = {},
) {
  // BullMQ requires maxRetriesPerRequest: null for a worker.
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  connection.on('error', (error) => console.error(`Redis connection lost: ${error.message}`));

  const queue = new Queue('system', {
    connection,
    prefix,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  });
  const worker = new Worker(
    'system',
    async (job) => {
      if (job.name === 'ping') return 'pong';
      const run = jobs[job.name];
      if (!run) throw new Error(`Unknown job: ${job.name}`);
      await run();
    },
    { connection, prefix },
  );
  worker.on('completed', (job) => console.log(`Job ${job.name} ${job.id} is done.`));
  worker.on('failed', (job, error) => console.error(`Job ${job?.name} ${job?.id} failed: ${error.message}`));
  worker.on('error', (error) => console.error(`Worker error: ${error.message}`));

  return {
    queue,
    worker,
    async close() {
      await worker.close();
      await queue.close();
      connection.disconnect();
    },
  };
}
