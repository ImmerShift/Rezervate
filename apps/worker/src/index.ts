import { assertSafeDatabaseUser, createPool, readKeys } from '@rezervate/db';
import {
  createHttpEmailProvider,
  createOutbox,
  defaultIotRegistry,
  defaultPaymentGateways,
  type SendEmail,
} from '@rezervate/integrations';
import { databaseUrl, optionalText, readSettings, redisUrl, requiredText, SettingsError } from '@rezervate/shared';
import { refreshRates } from './exchange-rates.ts';
import { dispatchDueIotCommandsJob } from './iot-jobs.ts';
import { dispatchDueIssueNotificationsJob, escalateOverdueIssuesJob } from './issue-jobs.ts';
import { processMessageQueueJob, purgeOldMessageLogsJob, queueDueStayMessagesJob } from './message-jobs.ts';
import {
  alertOverdueBalancesJob,
  reconcilePendingPaymentsJob,
  releaseExpiredHoldsJob,
  sendBalanceRemindersJob,
  sendPaymentRemindersJob,
} from './payment-jobs.ts';
import { startSystemQueue } from './system-queue.ts';

function settings() {
  try {
    return readSettings({
      REDIS_URL: redisUrl,
      DATABASE_URL: databaseUrl,
      ENCRYPTION_KEYS: requiredText,
      LINK_SIGNING_KEY: optionalText,
      MAIL_OUTBOX: optionalText,
      EMAIL_PROVIDER_URL: optionalText,
      EMAIL_PROVIDER_API_KEY: optionalText,
      EMAIL_FROM_ADDRESS: optionalText,
      WEB_URL: optionalText,
      BASE_DOMAIN: optionalText,
    });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

const config = settings();
const pool = createPool(config.DATABASE_URL);
const encKeys = readKeys(config.ENCRYPTION_KEYS);
const noEmail: SendEmail = async () => {
  throw new Error('No email provider is set.');
};
const send =
  config.EMAIL_PROVIDER_URL && config.EMAIL_PROVIDER_API_KEY && config.EMAIL_FROM_ADDRESS
    ? createHttpEmailProvider({
        endpoint: config.EMAIL_PROVIDER_URL,
        apiKey: config.EMAIL_PROVIDER_API_KEY,
        fromAddress: config.EMAIL_FROM_ADDRESS,
      })
    : config.MAIL_OUTBOX
      ? createOutbox(config.MAIL_OUTBOX)
      : noEmail;
const paymentGateways = defaultPaymentGateways();
const iotRegistry = defaultIotRegistry();

try {
  await assertSafeDatabaseUser(pool);
} catch (error) {
  console.error(`The worker cannot start. ${(error as Error).message}`);
  process.exit(1);
}

const web = {
  webUrl: config.WEB_URL ?? 'http://localhost:3000',
  baseDomain: (config.BASE_DOMAIN ?? 'localhost').toLowerCase(),
  linkSigningKey: config.LINK_SIGNING_KEY,
};

const system = startSystemQueue(config.REDIS_URL, undefined, {
  'exchange-rates': () => refreshRates(pool),
  'release-holds': () => releaseExpiredHoldsJob(pool),
  'payment-reminders': () => sendPaymentRemindersJob(pool, send),
  'payment-status': () => reconcilePendingPaymentsJob(pool, encKeys, send, paymentGateways, new Date(), web),
  'balance-reminders': () => sendBalanceRemindersJob(pool, encKeys, send, new Date(), web),
  'overdue-balances': () => alertOverdueBalancesJob(pool),
  'message-queue': () => processMessageQueueJob(pool, { sendEmail: send }),
  'stay-messages': () => queueDueStayMessagesJob(pool, encKeys, new Date(), web),
  'purge-old-messages': () => purgeOldMessageLogsJob(pool),
  'issue-notifications': () => dispatchDueIssueNotificationsJob(pool, send),
  'issue-escalations': () => escalateOverdueIssuesJob(pool, send),
  'iot-commands': () => dispatchDueIotCommandsJob(pool, encKeys, send, iotRegistry),
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void system.close().then(() => pool.end()));
}

// 1 test job at start shows that the queue works.
await system.queue.add('ping', {});
// 05:00 in Bali each day (7.3.9), and 1 time now, so a new server has rates at once.
await system.queue.upsertJobScheduler('exchange-rates', { pattern: '0 5 * * *', tz: 'Asia/Makassar' });
await system.queue.add('exchange-rates', {});
// Every 60 seconds: release expired holds (3.5.18), send 3-minute M02 reminders (3.5.21), reconcile expired links (3.5.22).
await system.queue.upsertJobScheduler('release-holds', { every: 60_000 });
await system.queue.upsertJobScheduler('payment-reminders', { every: 60_000 });
await system.queue.upsertJobScheduler('payment-status', { every: 60_000 });
// Hourly: M15 balance reminders at 09:00 hotel time (4.3.5 to 4.3.7) and overdue staff alerts at 10:00 hotel time (4.3.8).
await system.queue.upsertJobScheduler('balance-reminders', { pattern: '0 * * * *' });
await system.queue.upsertJobScheduler('overdue-balances', { pattern: '0 * * * *' });
// Section 23.11 timed message jobs: queue every 10s, stay messages every 5m, 24-month purge daily 03:00 Bali time.
await system.queue.upsertJobScheduler('message-queue', { every: 10_000 });
await system.queue.upsertJobScheduler('stay-messages', { every: 300_000 });
await system.queue.upsertJobScheduler('purge-old-messages', { pattern: '0 3 * * *', tz: 'Asia/Makassar' });
await system.queue.upsertJobScheduler('issue-notifications', { every: 60_000 });
await system.queue.upsertJobScheduler('issue-escalations', { every: 60_000 });
await system.queue.upsertJobScheduler('iot-commands', { every: 60_000 });
console.log('The worker started.');
