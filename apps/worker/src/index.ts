import { readSettings, redisUrl, SettingsError } from '@rezervate/shared';
import { startSystemQueue } from './system-queue.ts';

function settings() {
  try {
    return readSettings({ REDIS_URL: redisUrl });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const system = startSystemQueue(settings().REDIS_URL);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void system.close());
}

// 1 test job at start shows that the queue works.
await system.queue.add('ping', {});
console.log('The worker started.');
